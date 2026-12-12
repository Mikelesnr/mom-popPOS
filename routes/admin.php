<?php

use App\Http\Controllers\Admin\AdminShopController;
use App\Http\Controllers\Admin\AdminUserController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| System Admin Routes
|--------------------------------------------------------------------------
|
| Gated by the `system-admin` gate defined in AppServiceProvider — only
| users with UserRole::SYSTEM_ADMIN can reach these. The admin dashboard
| is the manual billing surface while PayNow is not in place.
|
*/

Route::middleware(['auth', 'can:system-admin'])
    ->prefix('admin')
    ->name('admin.')
    ->group(function () {
        Route::get('/shops', [AdminShopController::class, 'index'])
            ->name('shops.index');

        Route::post('/shops/{shop}/license/activate', [AdminShopController::class, 'activate'])
            ->name('shops.license.activate');

        Route::post('/shops/{shop}/license/deactivate', [AdminShopController::class, 'deactivate'])
            ->name('shops.license.deactivate');

        Route::post('/shops/{shop}/license/extend', [AdminShopController::class, 'extend'])
            ->name('shops.license.extend');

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
    });
