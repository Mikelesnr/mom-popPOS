<?php

use App\Http\Controllers\Admin\AdminShopController;
use App\Http\Controllers\Admin\AdminUserController;
use App\Http\Controllers\Admin\ExceptionRequestController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| System Admin Routes
|--------------------------------------------------------------------------
|
| Shop subscription visibility is open to system staff/accountants/admin via
| `view-system-shops`. License renewals (activate/extend) require
| `renew-shop-licenses` (admin or system accountant). Deactivation, manual
| overrides, platform users, and exception approvals remain `system-admin` only.
|
*/

Route::middleware(['auth'])
    ->prefix('admin')
    ->name('admin.')
    ->group(function () {
        Route::get('/shops', [AdminShopController::class, 'index'])
            ->middleware('can:view-system-shops')
            ->name('shops.index');

        Route::post('/shops/{shop}/license/activate', [AdminShopController::class, 'activate'])
            ->middleware('can:renew-shop-licenses')
            ->name('shops.license.activate');

        Route::post('/shops/{shop}/license/extend', [AdminShopController::class, 'extend'])
            ->middleware('can:renew-shop-licenses')
            ->name('shops.license.extend');

        Route::middleware('can:system-admin')->group(function () {
            Route::post('/shops/{shop}/license/deactivate', [AdminShopController::class, 'deactivate'])
                ->name('shops.license.deactivate');

            // Full manual override — matches LicenseController::update's payload,
            // with admin-event logging attached.
            Route::patch('/shops/{shop}/license', [AdminShopController::class, 'update'])
                ->name('shops.license.update');

            // Platform users (new)
            Route::get('/users', [AdminUserController::class, 'index'])->name('users.index');
            Route::post('/users', [AdminUserController::class, 'store'])->name('users.store');
            Route::patch('/users/{user}', [AdminUserController::class, 'update'])->name('users.update');
            Route::delete('/users/{user}', [AdminUserController::class, 'destroy'])->name('users.destroy');
            Route::post('/users/{user}/send-password-reset', [AdminUserController::class, 'sendPasswordReset'])
                ->name('users.send-password-reset');

            // Exception requests from accountants
            Route::get('/exception-requests', [ExceptionRequestController::class, 'index'])->name('exception-requests.index');
            Route::post('/exception-requests/{exception}/approve', [ExceptionRequestController::class, 'approve'])->name('exception-requests.approve');
            Route::post('/exception-requests/{exception}/deny', [ExceptionRequestController::class, 'deny'])->name('exception-requests.deny');
        });
    });
