<?php

namespace App\Providers;

use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\URL;
use App\Models\Shop;
use App\Models\User;
use App\Enums\UserRole;
use App\Services\UnitDeductionService;
use App\Services\LiquorDeductionService;
use App\Services\InventoryConverter;
use App\Services\ShotCounter;
use App\Services\UnitProductCreator;
use App\Services\BottleProductCreator;
use App\Services\ProductUpdater;
use App\Services\BottleProductUpdater;
use App\Services\UnitPrice;
use App\Services\RecipeDeductionService;
use App\Services\DeductionRouter;
use App\Mail\Transport\GmailApiTransport;
use Google\Client as GoogleClient;
use Google\Service\Gmail;
use Illuminate\Support\Facades\Mail;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Registered as a singleton for use in Sales, Metrics, and Stock
        $this->app->singleton(InventoryConverter::class, function ($app) {
            return new InventoryConverter();
        });

        $this->app->singleton(ShotCounter::class, function ($app) {
            return new ShotCounter($app->make(InventoryConverter::class));
        });

        // Register your creators, passing the existing CostConverter singleton
        $this->app->singleton(UnitProductCreator::class, function ($app) {
            return new UnitProductCreator(
                $app->make(UnitPrice::class)
            );
        });

        $this->app->singleton(BottleProductCreator::class, function ($app) {
            return new BottleProductCreator(
                $app->make(UnitPrice::class)
            );
        });

        $this->app->singleton(ProductUpdater::class, function ($app) {
            return new ProductUpdater(
                $app->make(UnitPrice::class)
            );
        });

        $this->app->singleton(BottleProductUpdater::class, function ($app) {
            return new BottleProductUpdater(
                $app->make(UnitPrice::class)
            );
        });

        // --- REGISTER UNIT DEDUCTION SERVICE ---
        // Instruct Laravel to always return the same instance when asked for this class.
        $this->app->singleton(UnitDeductionService::class, function ($app) {
            return new UnitDeductionService();
        });

        // ✅ Bind LiquorDeductionService so Laravel injects the Converter automatically
        $this->app->singleton(LiquorDeductionService::class, function ($app) {
            return new LiquorDeductionService(
                $app->make(InventoryConverter::class)
            );
        });

        // Bind CostConvertor
        $this->app->singleton(UnitPrice::class, function ($app) {
            return new UnitPrice(
                $app->make(InventoryConverter::class)
            );
        });

        $this->app->singleton(RecipeDeductionService::class, function ($app) {
            return new RecipeDeductionService();
        });

        $this->app->singleton(DeductionRouter::class, function ($app) {
            return new DeductionRouter(
                $app->make(UnitDeductionService::class),
                $app->make(LiquorDeductionService::class),
                $app->make(RecipeDeductionService::class),
            );
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Vite::prefetch(concurrency: 3);

        if (config('app.env') === 'production') {
            URL::forceScheme('https');
        }

        // =========================================================================
        // 1. SYSTEM-TIER SUPERIUS GATES (Global Infrastructure Platform Access)
        // =========================================================================

        // Absolute System Admin Gate (Michael's Master Controller Switch)
        Gate::define('system-admin', function (User $user) {
            return $user->role === UserRole::SYSTEM_ADMIN;
        });

        // System Operations Gate (For background maintenance/platform technicians)
        Gate::define('system-ops', function (User $user) {
            if ($user->role === UserRole::SYSTEM_ADMIN)
                return true;
            return in_array($user->role, [UserRole::SYSTEM_STAFF, UserRole::SYSTEM_TECHNICIAN]);
        });

        // Technician console (health, traffic, outages, stolen devices, owner/manager password resets)
        Gate::define('system-technician', function (User $user) {
            return in_array($user->role, [
                UserRole::SYSTEM_TECHNICIAN,
                UserRole::SYSTEM_ADMIN,
            ], true);
        });

        // View shop subscription state on the system dashboard (read-only for system staff/techs)
        Gate::define('view-system-shops', function (User $user) {
            return in_array($user->role, [
                UserRole::SYSTEM_ADMIN,
                UserRole::SYSTEM_ACCOUNTANT,
                UserRole::SYSTEM_STAFF,
                UserRole::SYSTEM_TECHNICIAN,
            ], true);
        });

        // Renew or extend shop licenses (only system admin and system accountant)
        Gate::define('renew-shop-licenses', function (User $user) {
            return in_array($user->role, [
                UserRole::SYSTEM_ADMIN,
                UserRole::SYSTEM_ACCOUNTANT,
            ], true);
        });

        // Accountants (and the system admin) work on shop accounts and payments
        Gate::define('system-accountant', function (User $user) {
            $roleVal = is_object($user->role) ? $user->role->value : (string)$user->role;
            return in_array($roleVal, ['system_accountant', 'system_admin'], true);
        });


        // Global Platform Accounting Gate (Future-proofed global audits)
        Gate::define('system-audit', function (User $user) {
            if ($user->role === UserRole::SYSTEM_ADMIN)
                return true;
            return $user->role === UserRole::SYSTEM_ACCOUNTANT;
        });


        // =========================================================================
        // 2. TENANT-TIER GATES (Store Level Data Enclaves)
        // =========================================================================

        // High-Level Business Logs Gate (Owners & Store Managers ONLY)
        // Controls: Gross Margin analysis, shop settings, and direct financial metrics
        Gate::define('view-shop-business-logs', function (User $user, string $shopId) {
            if ($user->role === UserRole::SYSTEM_ADMIN)
                return true;

            // Owners must own this specific storefront portfolio line
            if ($user->role === UserRole::OWNER) {
                return $user->ownedShops()->where('shops.id', $shopId)->exists();
            }

            // Shop Managers can view business logs only for their explicitly assigned home shop
            return $user->role === UserRole::SHOP_MANAGER && $user->shop_id === $shopId;
        });


        // Core Management Gate (Owners, Shop Managers, and Regular Managers)
        // Controls: Shift tracking updates, front-end cash-ups, and staff operations roster logs
        Gate::define('manage-shop-operations', function (User $user) {
            if ($user->role === UserRole::SYSTEM_ADMIN) {
                return true;
            }

            if ($user->role === UserRole::OWNER) {
                // Just verify they actually own at least one shop
                return $user->ownedShops()->exists();
            }

            $allowedManagers = [
                UserRole::SHOP_MANAGER,
                UserRole::MANAGER
            ];

            // Verify they are a manager and are assigned to a shop
            return in_array($user->role, $allowedManagers) && !is_null($user->shop_id);
        });

        // Frontline POS Execution Gate (Register staff session handling)
        // Controls: Opening transactions, registering line items, processing fluid volumetric metrics
        Gate::define('operate-pos', function (User $user, string $shopId) {
            if ($user->shop_id !== $shopId) {
                return false;
            }

            $allowedFrontline = [
                UserRole::CASHIER,
                UserRole::BARTENDER,
                UserRole::WAITER,
                UserRole::STAFF,
                UserRole::MANAGER,
                UserRole::SHOP_MANAGER
            ];

            return in_array($user->role, $allowedFrontline);
        });

        // Device mesh gate: anyone who may run a POS terminal for their own shop
        // may join that shop's device mesh (live sync + remote printing).
        Gate::define('join-device-mesh', function (User $user) {
            return !is_null($user->shop_id)
                && Gate::forUser($user)->allows('operate-pos', $user->shop_id);
        });

        // Shop print settings (auto-print receipts): owners of the shop and its
        // managers or shop managers. Built on the 'management' gate.
        Gate::define('manage-shop-print-settings', function (User $user, Shop $shop) {
            return Gate::forUser($user)->allows('management', $shop->id);
        });

        Gate::define('management', function (User $user, $shopId = null) {
            // 1. Owners check the shopsOwned relationship
            if ($user->role === UserRole::OWNER) {
                // If a shopId is provided, check ownership; otherwise, check if they own at least one shop
                return $shopId ? $user->shopsOwned()->where('shops.id', $shopId)->exists() : $user->shopsOwned()->exists();
            }

            // 2. Managers/Shop Managers check their assigned shop_id[cite: 4]
            if (in_array($user->role, [UserRole::MANAGER, UserRole::SHOP_MANAGER])) {
                return $shopId ? $user->shop_id === $shopId : !empty($user->shop_id);
            }

            return false;
        });

        Mail::extend('gmail-api', function (array $config = []) {
            $client = new GoogleClient();
            $client->setClientId($config['client_id']);
            $client->setClientSecret($config['client_secret']);
            $client->addScope(Gmail::GMAIL_SEND);
            $client->setAccessType('offline');

            // Do NOT call setAccessToken() with just a refresh_token.
            // Exchange the refresh token for a real access token instead.
            $token = $client->fetchAccessTokenWithRefreshToken($config['refresh_token']);

            // If the refresh token itself is invalid, fail loudly.
            if (isset($token['error'])) {
                throw new \RuntimeException(
                    'Gmail API token refresh failed: ' . ($token['error_description'] ?? $token['error'])
                );
            }

            // Now the client has a valid access_token + refresh_token internally.
            $client->setAccessToken($token);

            return new GmailApiTransport($client);
        });
    }
}
