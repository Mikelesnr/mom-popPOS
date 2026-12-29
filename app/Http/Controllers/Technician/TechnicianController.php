<?php

namespace App\Http\Controllers\Technician;

use App\Enums\UserRole;
use App\Http\Controllers\Concerns\ManagesUsers;
use App\Http\Controllers\Controller;
use App\Http\Middleware\RecordSystemTelemetry;
use App\Models\Order;
use App\Models\Shift;
use App\Models\Shop;
use App\Models\ShopDevice;
use App\Models\Table;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Schema;

/**
 * Platform technician support & monitoring console:
 *  - Check system health, database/cache/queue/mesh outages, and live traffic
 *  - Open any shop to inspect devices, owners, managers, and sync status
 *  - Disable stolen/lost devices (or reactivate them)
 *  - Trigger password reset emails for shop owners and managers
 */
class TechnicianController extends Controller
{
    use ManagesUsers;

    public function overview(Request $request)
    {
        Gate::authorize('system-technician');

        $q = trim((string) $request->query('q', ''));

        $traffic = $this->trafficSnapshot();
        $health = $this->healthSnapshot($traffic);
        $activity = $this->platformActivity();
        $shops = $this->shopsSummary($q);

        return response()->json([
            'server_time' => now()->toIso8601String(),
            'health' => $health,
            'traffic' => $traffic,
            'activity' => $activity,
            'recent_log_errors' => $this->recentLogErrors((int) $request->query('errors_page', 1)),
            'shops' => $shops,
        ]);
    }

    public function showShop(Request $request, Shop $shop)
    {
        Gate::authorize('system-technician');

        $shop->load(['owners:id,name,email,role', 'license']);

        $managers = User::query()
            ->where('shop_id', $shop->id)
            ->whereIn('role', [UserRole::SHOP_MANAGER, UserRole::MANAGER])
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'role', 'created_at']);

        $accounts = $shop->owners
            ->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'role' => 'owner',
            ])
            ->concat(
                $managers->map(fn (User $u) => [
                    'id' => $u->id,
                    'name' => $u->name,
                    'email' => $u->email,
                    'role' => $u->role->value,
                ]),
            )
            ->values();

        $devices = ShopDevice::query()
            ->where('shop_id', $shop->id)
            ->orderByDesc('last_seen_at')
            ->get()
            ->map(fn (ShopDevice $d) => $this->devicePayload($d))
            ->values();

        $license = $shop->license;
        $licenseStatus = !$license
            ? 'grace'
            : ($license->isCurrentlyValid() ? 'active' : ($license->paid_status ? 'expired' : 'inactive'));

        return response()->json([
            'shop' => [
                'id' => $shop->id,
                'name' => $shop->name,
                'shop_type' => $shop->shop_type?->value ?? $shop->shop_type,
                'tax_rate' => $shop->tax_rate,
                'auto_print_receipts' => (bool) $shop->auto_print_receipts,
                'license_status' => $licenseStatus,
                'expires_at' => $license?->expiresAt()?->toDateString(),
                'days_remaining' => $license?->daysRemaining(),
                'open_shifts' => Shift::where('shop_id', $shop->id)->whereNull('closed_at')->count(),
                'orders_24h' => Order::whereHas('shift', fn ($s) => $s->where('shop_id', $shop->id))
                    ->where('created_at', '>=', now()->subDay())
                    ->count(),
                'tables_24h' => Table::whereHas('shift', fn ($s) => $s->where('shop_id', $shop->id))
                    ->where('created_at', '>=', now()->subDay())
                    ->count(),
            ],
            'accounts' => $accounts,
            'devices' => $devices,
        ]);
    }

    public function sendPasswordReset(Request $request, Shop $shop, User $user)
    {
        Gate::authorize('system-technician');

        $isOwnerOfShop = $shop->owners()->where('users.id', $user->id)->exists();
        $isManagerOfShop = $user->shop_id === $shop->id
            && in_array($user->role, [UserRole::SHOP_MANAGER, UserRole::MANAGER], true);

        if (!$isOwnerOfShop && !$isManagerOfShop) {
            abort(403, 'Technicians can only send password resets for this shop\'s owners or managers.');
        }

        $status = $this->triggerPasswordResetFor($user);

        Log::info('technician_password_reset_sent', [
            'by' => $request->user()->id,
            'for' => $user->id,
            'shop_id' => $shop->id,
            'role' => $user->role->value,
            'status' => $status,
        ]);

        return response()->json([
            'ok' => $status === Password::RESET_LINK_SENT,
            'message' => $status === Password::RESET_LINK_SENT
                ? "Reset email sent to {$user->email}."
                : __($status),
        ]);
    }

    public function disableDevice(Request $request, Shop $shop, string $device)
    {
        Gate::authorize('system-technician');

        $row = ShopDevice::query()
            ->where('shop_id', $shop->id)
            ->whereKey($device)
            ->firstOrFail();

        $row->update([
            'blacklisted_at' => now(),
            'blacklisted_by' => $request->user()->id,
        ]);

        Cache::forget("mesh:{$shop->id}:presence:{$device}");
        Cache::forget("mesh:{$shop->id}:mail:{$device}");

        Log::warning('technician_device_disabled', [
            'by' => $request->user()->id,
            'shop_id' => $shop->id,
            'device_id' => $device,
        ]);

        return response()->json([
            'disabled' => true,
            'removed' => true,
            'device_id' => $device,
        ]);
    }

    public function reactivateDevice(Request $request, Shop $shop, string $device)
    {
        Gate::authorize('system-technician');

        $row = ShopDevice::query()
            ->where('shop_id', $shop->id)
            ->whereKey($device)
            ->firstOrFail();

        $row->update([
            'blacklisted_at' => null,
            'blacklisted_by' => null,
        ]);

        Log::info('technician_device_reactivated', [
            'by' => $request->user()->id,
            'shop_id' => $shop->id,
            'device_id' => $device,
        ]);

        return response()->json([
            'reactivated' => true,
            'removed' => false,
            'device_id' => $device,
        ]);
    }

    private function devicePayload(ShopDevice $d): array
    {
        return [
            'device_id' => $d->device_id,
            'name' => $d->name,
            'user_name' => $d->user_name,
            'is_kitchen' => (bool) $d->is_kitchen,
            'is_bar' => (bool) $d->is_bar,
            'can_print' => (bool) $d->can_print,
            'online' => $d->isOnline(),
            'last_seen_at' => optional($d->last_seen_at)->toIso8601String(),
            'last_sync_at' => optional($d->last_sync_at)->toIso8601String(),
            'removed' => $d->isBlacklisted(),
            'blacklisted_at' => optional($d->blacklisted_at)->toIso8601String(),
        ];
    }

    private function trafficSnapshot(): array
    {
        $now = now();
        $series = [];
        $requests5m = 0;
        $requests15m = 0;
        $requests60m = 0;
        $sync60m = 0;
        $errors4xx60m = 0;
        $errors5xx60m = 0;
        $errors5xx5m = 0;
        $durationTotal = 0;

        for ($i = 59; $i >= 0; $i--) {
            $minute = $now->copy()->subMinutes($i);
            $bucket = Cache::get(RecordSystemTelemetry::BUCKET_PREFIX . $minute->format('YmdHi'), [
                'requests' => 0,
                'sync_requests' => 0,
                'errors_4xx' => 0,
                'errors_5xx' => 0,
                'duration_ms_total' => 0,
            ]);

            $req = (int) ($bucket['requests'] ?? 0);
            $sync = (int) ($bucket['sync_requests'] ?? 0);
            $e4 = (int) ($bucket['errors_4xx'] ?? 0);
            $e5 = (int) ($bucket['errors_5xx'] ?? 0);
            $dur = (int) ($bucket['duration_ms_total'] ?? 0);

            $requests60m += $req;
            $sync60m += $sync;
            $errors4xx60m += $e4;
            $errors5xx60m += $e5;
            $durationTotal += $dur;

            if ($i < 15) {
                $requests15m += $req;
            }
            if ($i < 5) {
                $requests5m += $req;
                $errors5xx5m += $e5;
            }

            if ($i < 30) {
                $series[] = [
                    'time' => $minute->format('H:i'),
                    'requests' => $req,
                    'sync_requests' => $sync,
                    'errors_5xx' => $e5,
                    'avg_ms' => $req > 0 ? (int) round($dur / $req) : 0,
                ];
            }
        }

        return [
            'requests_5m' => $requests5m,
            'requests_15m' => $requests15m,
            'requests_60m' => $requests60m,
            'sync_requests_60m' => $sync60m,
            'errors_4xx_60m' => $errors4xx60m,
            'errors_5xx_60m' => $errors5xx60m,
            'errors_5xx_5m' => $errors5xx5m,
            'avg_latency_ms' => $requests60m > 0 ? (int) round($durationTotal / $requests60m) : 0,
            'series' => $series,
            'recent_errors' => Cache::get(RecordSystemTelemetry::ERRORS_KEY, []),
        ];
    }

    private function healthSnapshot(array $traffic): array
    {
        $dbStart = microtime(true);
        try {
            DB::select('SELECT 1');
            $dbProbe = [
                'status' => 'ok',
                'latency_ms' => (int) round((microtime(true) - $dbStart) * 1000),
                'driver' => DB::connection()->getDriverName(),
            ];
        } catch (\Throwable $e) {
            $dbProbe = [
                'status' => 'outage',
                'latency_ms' => null,
                'error' => $e->getMessage(),
            ];
        }

        $cacheStart = microtime(true);
        try {
            $probeKey = 'telemetry:probe:' . uniqid('', true);
            Cache::put($probeKey, 'ok', 10);
            $val = Cache::get($probeKey);
            Cache::forget($probeKey);
            $cacheProbe = [
                'status' => $val === 'ok' ? 'ok' : 'outage',
                'latency_ms' => (int) round((microtime(true) - $cacheStart) * 1000),
                'driver' => config('cache.default'),
            ];
        } catch (\Throwable $e) {
            $cacheProbe = [
                'status' => 'outage',
                'latency_ms' => null,
                'error' => $e->getMessage(),
            ];
        }

        $storageOk = is_writable(storage_path('logs')) && is_writable(storage_path('framework'));

        $pendingJobs = Schema::hasTable('jobs') ? DB::table('jobs')->count() : 0;
        $failedJobsCount = Schema::hasTable('failed_jobs') ? DB::table('failed_jobs')->count() : 0;
        $recentFailedJobs = Schema::hasTable('failed_jobs')
            ? DB::table('failed_jobs')
                ->orderByDesc('failed_at')
                ->limit(5)
                ->get(['uuid', 'connection', 'queue', 'failed_at', 'exception'])
                ->map(fn ($j) => [
                    'uuid' => $j->uuid,
                    'queue' => $j->queue,
                    'failed_at' => (string) $j->failed_at,
                    'summary' => strtok((string) $j->exception, "\n") ?: 'Job failed',
                ])
                ->values()
                ->all()
            : [];

        $stunUrls = array_values(array_filter((array) config('mesh.stun_urls', [])));
        $turnUrls = array_values(array_filter((array) config('mesh.turn_urls', [])));

        $overall = 'operational';
        if ($dbProbe['status'] === 'outage' || $cacheProbe['status'] === 'outage' || ($traffic['errors_5xx_5m'] ?? 0) >= 5) {
            $overall = 'outage';
        } elseif (($traffic['errors_5xx_60m'] ?? 0) > 0 || $failedJobsCount > 0 || !$storageOk) {
            $overall = 'degraded';
        }

        return [
            'overall' => $overall,
            'database' => $dbProbe,
            'cache' => $cacheProbe,
            'storage' => ['status' => $storageOk ? 'ok' : 'degraded'],
            'queue' => [
                'connection' => config('queue.default'),
                'pending_jobs' => $pendingJobs,
                'failed_jobs' => $failedJobsCount,
                'recent_failed' => $recentFailedJobs,
            ],
            'mesh' => [
                'stun_configured' => count($stunUrls) > 0,
                'stun_count' => count($stunUrls),
                'turn_configured' => count($turnUrls) > 0 && !empty(config('mesh.turn_secret')),
            ],
            'mail' => [
                'mailer' => config('mail.default'),
            ],
            'runtime' => [
                'php' => PHP_VERSION,
                'laravel' => app()->version(),
                'app_env' => config('app.env'),
            ],
        ];
    }

    private function platformActivity(): array
    {
        $cutoff24h = now()->subDay();
        $cutoff1h = now()->subHour();
        $onlineCutoff = now()->subSeconds(30);

        $shops = Shop::with('license')->get();
        $activeLicenses = 0;
        $expiredLicenses = 0;
        foreach ($shops as $shop) {
            if ($shop->license && $shop->license->isCurrentlyValid()) {
                $activeLicenses++;
            } elseif ($shop->license) {
                $expiredLicenses++;
            }
        }

        $activeSessions = Schema::hasTable('sessions')
            ? DB::table('sessions')->where('last_activity', '>=', now()->subMinutes(15)->timestamp)->count()
            : 0;

        return [
            'total_shops' => $shops->count(),
            'active_licenses' => $activeLicenses,
            'expired_licenses' => $expiredLicenses,
            'total_devices' => ShopDevice::count(),
            'online_devices' => ShopDevice::whereNull('blacklisted_at')->where('last_seen_at', '>=', $onlineCutoff)->count(),
            'disabled_devices' => ShopDevice::whereNotNull('blacklisted_at')->count(),
            'orders_last_hour' => Order::where('created_at', '>=', $cutoff1h)->count(),
            'orders_24h' => Order::where('created_at', '>=', $cutoff24h)->count(),
            'tables_24h' => Table::where('created_at', '>=', $cutoff24h)->count(),
            'open_shifts' => Shift::whereNull('closed_at')->count(),
            'active_sessions' => $activeSessions,
        ];
    }

    /**
     * Server log errors, newest first, one page at a time. Reads the end of the
     * log file (the last 256KB), so it stays quick on a large log.
     */
    private function recentLogErrors(int $page = 1, int $perPage = 10): array
    {
        $page = max(1, $page);
        $empty = ['data' => [], 'page' => $page, 'last_page' => 1, 'total' => 0];

        $path = storage_path('logs/laravel.log');
        if (!is_file($path) || !is_readable($path)) {
            return $empty;
        }

        try {
            $size = filesize($path);
            if ($size === false || $size === 0) {
                return $empty;
            }
            $handle = fopen($path, 'rb');
            if (!$handle) {
                return $empty;
            }
            $chunk = min($size, 262144);
            fseek($handle, -$chunk, SEEK_END);
            $tail = fread($handle, $chunk) ?: '';
            fclose($handle);

            $lines = preg_split('/\r?\n/', $tail) ?: [];
            $errors = [];
            foreach (array_reverse($lines) as $line) {
                if (preg_match('/^\[(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}[^\]]*)\]\s+\S+\.(ERROR|CRITICAL|EMERGENCY):\s*(.+)$/', $line, $m)) {
                    $errors[] = ['at' => $m[1], 'level' => $m[2], 'message' => mb_substr($m[3], 0, 220)];
                }
            }

            $total = count($errors);
            $lastPage = max(1, (int) ceil($total / $perPage));
            $page = min($page, $lastPage);

            return [
                'data' => array_slice($errors, ($page - 1) * $perPage, $perPage),
                'page' => $page,
                'last_page' => $lastPage,
                'total' => $total,
            ];
        } catch (\Throwable) {
            return $empty;
        }
    }

    private function shopsSummary(string $q): array
    {
        $query = Shop::with(['owners:id,name,email', 'license'])->orderBy('name');

        if ($q !== '') {
            $like = '%' . $q . '%';
            $query->where(function ($w) use ($like) {
                $w->where('name', 'like', $like)
                    ->orWhereHas('owners', function ($o) use ($like) {
                        $o->where('name', 'like', $like)->orWhere('email', 'like', $like);
                    });
            });
        }

        $shops = $query->get();
        $shopIds = $shops->pluck('id');

        $devicesByShop = ShopDevice::whereIn('shop_id', $shopIds)
            ->get()
            ->groupBy('shop_id');

        $managersByShop = User::whereIn('shop_id', $shopIds)
            ->whereIn('role', [UserRole::SHOP_MANAGER, UserRole::MANAGER])
            ->get(['id', 'shop_id'])
            ->groupBy('shop_id');

        return $shops->map(function (Shop $shop) use ($devicesByShop, $managersByShop) {
            $devices = $devicesByShop->get($shop->id, collect());
            $license = $shop->license;
            $licenseStatus = !$license
                ? 'grace'
                : ($license->isCurrentlyValid() ? 'active' : ($license->paid_status ? 'expired' : 'inactive'));

            $lastSync = $devices->pluck('last_sync_at')->filter()->max();

            return [
                'id' => $shop->id,
                'name' => $shop->name,
                'shop_type' => $shop->shop_type?->value ?? $shop->shop_type,
                'license_status' => $licenseStatus,
                'expires_at' => $license?->expiresAt()?->toDateString(),
                'owners_count' => $shop->owners->count(),
                'managers_count' => $managersByShop->get($shop->id, collect())->count(),
                'devices_count' => $devices->count(),
                'online_devices_count' => $devices->filter(fn (ShopDevice $d) => !$d->isBlacklisted() && $d->isOnline())->count(),
                'disabled_devices_count' => $devices->filter(fn (ShopDevice $d) => $d->isBlacklisted())->count(),
                'last_sync_at' => optional($lastSync)->toIso8601String(),
            ];
        })->values()->all();
    }
}
