<?php

// routes/auth_api.php

use App\Http\Controllers\Auth\RegisteredUserController;
use App\Http\Controllers\Auth\AuthenticatedSessionController;
use App\Http\Controllers\Auth\NewPasswordController;
use App\Http\Controllers\Auth\PasswordResetLinkController;
use App\Http\Controllers\Auth\VerifyEmailController;

use Illuminate\Support\Facades\Route;

Route::post('/register', [RegisteredUserController::class, 'storeApi']);
Route::post('/login', [AuthenticatedSessionController::class, 'storeApi']);
Route::post('/password/email', [PasswordResetLinkController::class, 'storeApi']);
Route::post('/password/reset', [NewPasswordController::class, 'storeApi']);
Route::post('/email/verify', [VerifyEmailController::class, 'storeApi']);
