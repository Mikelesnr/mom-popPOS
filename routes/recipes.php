<?php

use App\Http\Controllers\Stock\RecipeController;
use Illuminate\Support\Facades\Route;

Route::middleware('can:management')
    ->prefix('recipes')
    ->name('recipes.')
    ->group(function () {
        Route::get('/', [RecipeController::class, 'index'])->name('index');
        Route::post('/', [RecipeController::class, 'store'])->name('store');
        Route::get('/{recipe}', [RecipeController::class, 'show'])->name('show');
        Route::put('/{recipe}', [RecipeController::class, 'update'])->name('update');
        Route::delete('/{recipe}', [RecipeController::class, 'destroy'])->name('destroy');
        Route::put('/{recipe}/ingredients', [RecipeController::class, 'syncIngredients'])
            ->name('ingredients.sync');
        Route::get('/for-product/{productId}', [RecipeController::class, 'forProduct'])
            ->name('for-product');
    });
