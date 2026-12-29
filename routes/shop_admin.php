<?php

use App\Http\Controllers\Devices\ShopDeviceController;
use App\Http\Controllers\Sales\ShopExportController;
use App\Http\Controllers\ShopController;
use Illuminate\Support\Facades\Route;

// Shop administration for owners, shop managers and managers: devices (see and
// remove), the shop's tax rate, and spreadsheet exports. Each controller checks
// the "management" gate for the shop.
Route::prefix('shops/{shop}')->name('shop.')->group(function () {
    Route::get('devices', [ShopDeviceController::class, 'index'])->name('devices.index');
    Route::post('devices/{device}/wipe', [ShopDeviceController::class, 'wipe'])->name('devices.wipe');
    Route::post('devices/{device}/reactivate', [ShopDeviceController::class, 'reactivate'])->name('devices.reactivate');
    Route::patch('tax', [ShopController::class, 'updateTax'])->name('tax.update');
    Route::get('exports/sales.csv', [ShopExportController::class, 'sales'])->name('exports.sales');
    Route::get('exports/stock.csv', [ShopExportController::class, 'stock'])->name('exports.stock');
});
