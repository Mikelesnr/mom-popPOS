<?php

namespace App\Http\Controllers\Admin;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\AdminLicenseEvent;
use App\Models\Shop;
use App\Models\ShopLicense;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class AdminShopController extends Controller
{
    private const RENEWAL_ACTIONS = [
        'activate',
        'extend',
        'update',
        'payment_recorded',
        'exception_approved',
    ];

    /**
     * GET /admin/shops?page=1&per_page=20&q=search
     * Alphabetical list with license state for each shop.
     */
    public function index(Request $request)
    {
        Gate::authorize('view-system-shops');

        $validated = $request->validate([
            'per_page' => ['sometimes', 'integer', 'min:5', 'max:100'],
            'q' => ['sometimes', 'nullable', 'string', 'max:255'],
        ]);

        $perPage = (int) ($validated['per_page'] ?? 20);
        $q = trim((string) ($validated['q'] ?? ''));
        $isAdmin = $request->user()?->role === UserRole::SYSTEM_ADMIN;

        $with = ['owners:id,name,email', 'license'];
        if ($isAdmin) {
            $with['licenseEvents'] = fn ($events) => $events
                ->whereIn('action', self::RENEWAL_ACTIONS)
                ->with('admin:id,name,email,role')
                ->orderByDesc('created_at')
                ->orderByDesc('id');
        }

        $query = Shop::with($with)->orderBy('name');

        if ($q !== '') {
            $like = '%' . $q . '%';
            $query->where(function ($w) use ($like) {
                $w->where('name', 'like', $like)
                    ->orWhereHas('owners', function ($o) use ($like) {
                        $o->where('name', 'like', $like)
                            ->orWhere('email', 'like', $like);
                    });
            });
        }

        $paginated = $query->paginate($perPage)->withQueryString();

        $paginated->getCollection()->transform(
            fn(Shop $shop) => $this->shopPayload($shop, $isAdmin)
        );

        return response()->json($paginated);
    }

    /**
     * POST /admin/shops/{shop}/license/activate
     * Body: { days?: int (default 30), notes?: string }
     * Starts a fresh window from today. Creates the row if missing.
     */
    public function activate(Request $request, Shop $shop)
    {
        Gate::authorize('renew-shop-licenses');

        $validated = $request->validate([
            'days' => ['sometimes', 'integer', 'min:1', 'max:3650'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        $days = (int) ($validated['days'] ?? 30);

        return DB::transaction(function () use ($shop, $days, $validated, $request) {
            $previous = $shop->license;
            $previousStatus = $previous?->isCurrentlyValid() ? 'active' : ($previous ? 'inactive' : 'none');
            $previousExpiry = $previous?->expiresAt()?->toDateString();

            $license = ShopLicense::updateOrCreate(
                ['shop_id' => $shop->id],
                [
                    'paid_date' => now()->toDateString(),
                    'duration_days' => $days,
                    'paid_status' => true,
                    // Only overwrite notes if the request actually sent them,
                    // so reactivating doesn't erase an admin's earlier note.
                    'notes' => array_key_exists('notes', $validated)
                        ? $validated['notes']
                        : ($previous?->notes),
                ],
            );

            $this->logEvent(
                $shop,
                $request->user(),
                'activate',
                $days,
                $previousStatus,
                'active',
                $previousExpiry,
                $license->expiresAt()->toDateString(),
                $validated['notes'] ?? null,
            );

            return response()->json($this->licensePayload($license));
        });
    }

    /**
     * POST /admin/shops/{shop}/license/deactivate
     * Body: { notes?: string }
     * Sets paid_status=false. Preserves the current window so reactivation
     * does not hand them a fresh window they did not pay for.
     */
    public function deactivate(Request $request, Shop $shop)
    {
        Gate::authorize('system-admin');

        $validated = $request->validate([
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        return DB::transaction(function () use ($shop, $validated, $request) {
            $previous = $shop->license;
            $previousStatus = $previous?->isCurrentlyValid() ? 'active' : ($previous ? 'inactive' : 'none');
            $previousExpiry = $previous?->expiresAt()?->toDateString();

            $license = ShopLicense::updateOrCreate(
                ['shop_id' => $shop->id],
                [
                    // Keep the existing window if there is one; otherwise open
                    // a zero-day window dated today so the row always exists.
                    'paid_date' => $previous?->paid_date?->toDateString()
                        ?? now()->toDateString(),
                    'duration_days' => (int) ($previous?->duration_days ?? 0),
                    'paid_status' => false,
                    'notes' => array_key_exists('notes', $validated)
                        ? $validated['notes']
                        : ($previous?->notes),
                ],
            );

            $this->logEvent(
                $shop,
                $request->user(),
                'deactivate',
                null,
                $previousStatus,
                'inactive',
                $previousExpiry,
                $license->expiresAt()->toDateString(),
                $validated['notes'] ?? null,
            );

            return response()->json($this->licensePayload($license));
        });
    }

    /**
     * POST /admin/shops/{shop}/license/extend
     * Body: { days: int (required), notes?: string }
     * Extends from current expiry if in the future, otherwise from today.
     * Preserves the current paid_status. Rewrites paid_date and duration_days
     * so that expiresAt() returns exactly the intended new expiry.
     */
    public function extend(Request $request, Shop $shop)
    {
        Gate::authorize('renew-shop-licenses');

        $validated = $request->validate([
            'days' => ['required', 'integer', 'min:1', 'max:3650'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        $days = (int) $validated['days'];

        return DB::transaction(function () use ($shop, $days, $validated, $request) {
            $previous = $shop->license;
            $previousStatus = $previous?->isCurrentlyValid() ? 'active' : ($previous ? 'inactive' : 'none');
            $previousExpiry = $previous?->expiresAt()?->toDateString();

            if (!$previous) {
                // No row yet: extend behaves like activate.
                $license = ShopLicense::create([
                    'shop_id' => $shop->id,
                    'paid_date' => now()->toDateString(),
                    'duration_days' => $days,
                    'paid_status' => true,
                    'notes' => $validated['notes'] ?? null,
                ]);

                $this->logEvent(
                    $shop,
                    $request->user(),
                    'extend',
                    $days,
                    'none',
                    'active',
                    null,
                    $license->expiresAt()->toDateString(),
                    $validated['notes'] ?? null,
                );

                return response()->json($this->licensePayload($license));
            }

            // Extend from current expiry if it is still in the future,
            // otherwise from today. Either way, the new window is expressed
            // as "paid_date = today, duration_days = (newExpiry - today)".
            $currentExpiry = $previous->expiresAt();
            $from = $currentExpiry->isFuture()
                ? $currentExpiry->copy()
                : Carbon::today();
            $newExpiry = $from->copy()->addDays($days);

            $today = Carbon::today();
            $newDuration = (int) $today->diffInDays($newExpiry, false);
            if ($newDuration < 1) {
                $newDuration = $days;
            }

            $previous->update([
                'paid_date' => $today->toDateString(),
                'duration_days' => $newDuration,
                'paid_status' => $previous->paid_status,
                'notes' => array_key_exists('notes', $validated)
                    ? $validated['notes']
                    : $previous->notes,
            ]);

            $license = $previous->fresh();

            $this->logEvent(
                $shop,
                $request->user(),
                'extend',
                $days,
                $previousStatus,
                $license->isCurrentlyValid() ? 'active' : 'inactive',
                $previousExpiry,
                $license->expiresAt()->toDateString(),
                $validated['notes'] ?? null,
            );

            return response()->json($this->licensePayload($license));
        });
    }

    /**
     * PATCH /admin/shops/{shop}/license
     * Full manual override — same payload as LicenseController::update,
     * plus admin-event logging. Useful for "backdated" corrections.
     */
    public function update(Request $request, Shop $shop)
    {
        Gate::authorize('system-admin');

        $validated = $request->validate([
            'paid_date' => ['required', 'date'],
            'duration_days' => ['required', 'integer', 'min:0', 'max:3650'],
            'paid_status' => ['required', 'boolean'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        return DB::transaction(function () use ($shop, $validated, $request) {
            $previous = $shop->license;
            $previousStatus = $previous?->isCurrentlyValid() ? 'active' : ($previous ? 'inactive' : 'none');
            $previousExpiry = $previous?->expiresAt()?->toDateString();

            $license = ShopLicense::updateOrCreate(
                ['shop_id' => $shop->id],
                $validated,
            );

            $this->logEvent(
                $shop,
                $request->user(),
                'update',
                null,
                $previousStatus,
                $license->isCurrentlyValid() ? 'active' : 'inactive',
                $previousExpiry,
                $license->expiresAt()->toDateString(),
                $validated['notes'] ?? null,
            );

            return response()->json($this->licensePayload($license));
        });
    }

    private function shopPayload(Shop $shop, bool $includeRenewalActor = false): array
    {
        $license = $shop->license;

        $payload = [
            'id' => $shop->id,
            'name' => $shop->name,
            'shop_type' => $shop->shop_type?->value ?? $shop->shop_type,
            'owners' => $shop->owners->map(fn($u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
            ])->values(),
            'license' => $license ? [
                'paid_status' => (bool) $license->paid_status,
                'paid_date' => optional($license->paid_date)->toDateString(),
                'duration_days' => (int) $license->duration_days,
                'expires_at' => $license->expiresAt()->toDateString(),
                'days_remaining' => $license->daysRemaining(),
                'is_currently_valid' => $license->isCurrentlyValid(),
                'is_expiring_soon' => $license->isCurrentlyValid()
                    && $license->daysRemaining() <= config('license.expiring_soon_days', 10),
                'notes' => $license->notes,
            ] : null,
            'has_explicit_license' => $license !== null,
        ];

        if ($includeRenewalActor) {
            $latestRenewal = $shop->relationLoaded('licenseEvents')
                ? $shop->licenseEvents->first()
                : null;

            $payload['last_renewed_by'] = $latestRenewal ? [
                'id' => $latestRenewal->admin?->id,
                'name' => $latestRenewal->admin?->name ?? 'System',
                'email' => $latestRenewal->admin?->email,
                'role' => $latestRenewal->admin?->role?->value ?? $latestRenewal->admin?->role,
                'action' => $latestRenewal->action,
                'days' => $latestRenewal->days,
                'at' => optional($latestRenewal->created_at)->toIso8601String(),
            ] : null;
        }

        return $payload;
    }

    private function licensePayload(ShopLicense $license): array
    {
        return [
            'license' => [
                'paid_status' => (bool) $license->paid_status,
                'paid_date' => optional($license->paid_date)->toDateString(),
                'duration_days' => (int) $license->duration_days,
                'expires_at' => $license->expiresAt()->toDateString(),
                'days_remaining' => $license->daysRemaining(),
                'is_currently_valid' => $license->isCurrentlyValid(),
                'is_expiring_soon' => $license->isCurrentlyValid()
                    && $license->daysRemaining() <= config('license.expiring_soon_days', 10),
                'notes' => $license->notes,
            ],
            'is_currently_valid' => $license->isCurrentlyValid(),
        ];
    }

    private function logEvent(
        Shop $shop,
        ?\App\Models\User $admin,
        string $action,
        ?int $days,
        ?string $previousStatus,
        ?string $newStatus,
        ?string $previousExpiry,
        ?string $newExpiry,
        ?string $notes,
    ): void {
        AdminLicenseEvent::create([
            'shop_id' => $shop->id,
            'admin_user_id' => $admin?->id,
            'action' => $action,
            'days' => $days,
            'previous_status' => $previousStatus,
            'new_status' => $newStatus,
            'previous_expires_at' => $previousExpiry,
            'new_expires_at' => $newExpiry,
            'notes' => $notes,
        ]);
    }
}
