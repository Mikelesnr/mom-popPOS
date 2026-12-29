<?php

use App\Http\Controllers\Sales\SyncOrdersController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Web/PWA Sales Sub-Router
|--------------------------------------------------------------------------
*/
Route::prefix('sales')->name('sales.')->group(function () {

    // Idempotent order synchronization endpoint
    Route::post('/sync-orders', [SyncOrdersController::class, 'syncOrders'])
        ->middleware(\App\Http\Middleware\RefuseBlacklistedDevice::class)
        ->name('sync.orders');

    // Idempotent table synchronization endpoint
    Route::post('/sync-tables', [SyncOrdersController::class, 'syncTables'])
        ->middleware(\App\Http\Middleware\RefuseBlacklistedDevice::class)
        ->name('sync.tables');
});
