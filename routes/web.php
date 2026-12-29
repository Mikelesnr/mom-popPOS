<?php

use App\Http\Controllers\ProfileController;
use App\Http\Controllers\Expenses\ExpenseController;
use Illuminate\Foundation\Application;
use Illuminate\Support\Facades\Route;
use App\Models\Shift;
use App\Models\Shop;
use Inertia\Inertia;
use Illuminate\Support\Facades\Auth;

Route::get('/', function () {
    return Inertia::render('Welcome', [
        'canLogin' => Route::has('login'),
        'canRegister' => Route::has('register'),
        'laravelVersion' => Application::VERSION,
        'phpVersion' => PHP_VERSION,
    ]);
});

Route::get('/dashboard', function () {
    $user = Auth::user();

    // Check if there is an open shift for this shop
    $currentShift = null;
    if ($user && $user->shop_id) {
        $currentShift = Shift::where('shop_id', $user->shop_id)
            ->whereNull('closed_at')
            ->latest('opened_at')
            ->first();
    }

    return Inertia::render('Dashboard', [
        'auth' => [
            'user' => $user,
        ],
        'shopId' => $user->shop_id ?? null,
        'shops' => $user->shopsOwned ?? [], // optional if owner dashboards need it
        // The shop this device works for, so its name is on every slip
        'shop' => $user->shop_id ? Shop::query()->select(['id', 'name'])->find($user->shop_id) : null,
        'shift' => $currentShift ? [
            'id' => $currentShift->id,
            'opened_at' => $currentShift->opened_at,
            'closed_at' => $currentShift->closed_at,
            'user_id' => $currentShift->user_id,
        ] : null,
    ]);
})->middleware(['auth', 'verified'])->name('dashboard');

Route::middleware('auth')->group(function () {
    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    // Register Inventory Sub-Router
    require __DIR__ . '/inventory_pwa.php';

    // Register Sales Sub-Router
    require __DIR__ . '/sales_pwa.php';

    // Register stock subrouter
    require __DIR__ . '/stock.php';
    require __DIR__ . '/recipes.php';

    // Import Staff subrouter
    require __DIR__ . '/staff.php';

    // Import Shops subrouter
    require __DIR__ . '/shops.php';

    // Import expense subrouter
    require __DIR__ . '/expenses.php';

    // Register Cashup Sub-Router
    require __DIR__ . '/cashup.php';

    // Register device mesh (WebRTC signaling) Sub-Router
    require __DIR__ . '/devices.php';

    // Register shop administration (devices, tax, exports)
    require __DIR__ . '/shop_admin.php';

    // Accountant's shop accounts
    require __DIR__ . '/accountant.php';

    // Platform technician console (health, traffic, stolen devices, password resets)
    require __DIR__ . '/technician.php';

    // Register Audit Sub-Router
    require __DIR__ . '/audit.php';
});

// Register License Sub-Router
require __DIR__ . '/license.php';

// Authentication routes
require __DIR__ . '/auth.php';

// Admin routes (Verify routes/admin.php doesn't duplicate auth routes!)
require __DIR__ . '/admin.php';

Route::get('/privacy-policy', function () {
    return Inertia::render('Legal/PrivacyPolicy');
})->name('privacy.policy');

Route::get('/terms-of-use', function () {
    return Inertia::render('Legal/TermsOfUse');
})->name('terms.of.use');
