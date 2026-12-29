<?php

use App\Http\Controllers\Accountant\AccountantController;
use Illuminate\Support\Facades\Route;

// Accountant's shop accounts (system accountants and the system admin).
Route::middleware(['auth'])->prefix('accountant')->name('accountant.')->group(function () {
    Route::get('/', [AccountantController::class, 'index'])->name('index');
    Route::post('/shops/{shop}/warn', [AccountantController::class, 'warn'])->name('shops.warn');
    Route::post('/shops/{shop}/payments', [AccountantController::class, 'recordPayment'])->name('shops.payments');
    Route::post('/shops/{shop}/exceptions', [AccountantController::class, 'requestException'])->name('shops.exceptions');
});
