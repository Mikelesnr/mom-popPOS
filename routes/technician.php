<?php

use App\Http\Controllers\Technician\TechnicianController;
use Illuminate\Support\Facades\Route;

// Platform technician console: health/outage monitor, live traffic, open shop
// inspection, stolen device disabling, and owner/manager password resets.
Route::middleware(['auth', 'can:system-technician'])
    ->prefix('technician')
    ->name('technician.')
    ->group(function () {
        Route::get('/overview', [TechnicianController::class, 'overview'])->name('overview');
        Route::get('/shops/{shop}', [TechnicianController::class, 'showShop'])->name('shops.show');
        Route::post('/shops/{shop}/users/{user}/send-password-reset', [TechnicianController::class, 'sendPasswordReset'])
            ->name('shops.users.send-password-reset');
        Route::post('/shops/{shop}/devices/{device}/disable', [TechnicianController::class, 'disableDevice'])
            ->name('shops.devices.disable');
        Route::post('/shops/{shop}/devices/{device}/reactivate', [TechnicianController::class, 'reactivateDevice'])
            ->name('shops.devices.reactivate');
    });
