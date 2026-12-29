<?php

namespace App\Http\Controllers\Accountant;

use App\Http\Controllers\Controller;
use App\Models\AdminLicenseEvent;
use App\Models\LicenseExceptionRequest;
use App\Models\Shop;
use App\Services\ShopLicensing;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;

/**
 * The accountant's view of shop accounts: who has paid, who is overdue, and the
 * actions that go with it. Accountants can warn shops, record a payment, and ask
 * the admin for an exception. Only the admin approves exceptions.
 */
class AccountantController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        if (!$user) {
            abort(401, 'Unauthenticated.');
        }

        $roleVal = is_object($user->role) ? $user->role->value : (string) $user->role;
        if (!in_array($roleVal, ['system_accountant', 'system_admin'], true) && !Gate::allows('system-accountant')) {
            abort(403, 'Unauthorized. System accountant role required.');
        }

        // Determine exact table name for exception requests defensively
        $exceptionTable = 'license_exception_requests';
        if (!Schema::hasTable($exceptionTable)) {
            if (Schema::hasTable('admin_license_exception_requests')) {
                $exceptionTable = 'admin_license_exception_requests';
            } else {
                $exceptionTable = null;
            }
        }

        try {
            $shops = Shop::with(['license', 'owners'])->orderBy('name')->get()->map(function (Shop $shop) use ($exceptionTable) {
                $license = $shop->license;
                $status = !$license ? 'none' : ($license->isCurrentlyValid() ? 'active' : 'expired');

                $expiresAt = null;
                if ($license) {
                    if (method_exists($license, 'expiresAt')) {
                        try {
                            $expiresAtVal = $license->expiresAt();
                            $expiresAt = $expiresAtVal instanceof \DateTimeInterface
                                ? $expiresAtVal->format('Y-m-d')
                                : (is_string($expiresAtVal) ? date('Y-m-d', strtotime($expiresAtVal)) : null);
                        } catch (\Throwable $t) {
                        }
                    }
                    if (!$expiresAt && isset($license->expires_at)) {
                        $expiresAtVal = $license->expires_at;
                        $expiresAt = $expiresAtVal instanceof \DateTimeInterface
                            ? $expiresAtVal->format('Y-m-d')
                            : date('Y-m-d', strtotime($expiresAtVal));
                    }
                }

                $hasPendingRequest = false;
                if ($exceptionTable) {
                    $hasPendingRequest = DB::table($exceptionTable)
                        ->where('shop_id', $shop->id)
                        ->where('status', 'pending')
                        ->exists();
                }

                return [
                    'id' => $shop->id,
                    'name' => $shop->name,
                    'owners' => $shop->owners ? $shop->owners->pluck('email')->values() : collect([]),
                    'status' => $status,
                    'expires_at' => $expiresAt,
                    'days_remaining' => $status === 'active' ? $license->daysRemaining() : null,
                    'pending_request' => $hasPendingRequest,
                ];
            })->values();

            $requests = collect([]);
            if ($exceptionTable) {
                $requestsQuery = DB::table($exceptionTable)
                    ->where('requested_by', $user->id)
                    ->orderBy('created_at', 'desc')
                    ->limit(50)
                    ->get();

                $requests = $requestsQuery->map(function ($r) {
                    $shopName = DB::table('shops')->where('id', $r->shop_id)->value('name') ?? 'Unknown Shop';
                    return [
                        'id' => $r->id,
                        'shop' => $shopName,
                        'days' => $r->days,
                        'reason' => $r->reason,
                        'status' => $r->status,
                        'decision_note' => $r->decision_note ?? null,
                        'created_at' => $r->created_at ? date('Y-m-d H:i:s', strtotime($r->created_at)) : null,
                    ];
                });
            }

            return response()->json([
                'shops' => $shops,
                'my_requests' => $requests
            ]);
        } catch (\Exception $e) {
            Log::error('Accountant Index Exception: ' . $e->getMessage(), [
                'file' => $e->getFile(),
                'line' => $e->getLine()
            ]);

            return response()->json([
                'error' => 'An error occurred while loading accounts.',
                'message' => $e->getMessage(),
                'shops' => [],
                'my_requests' => []
            ], 500);
        }
    }

    public function warn(Request $request, Shop $shop)
    {
        $user = $request->user();
        if (!$user) {
            abort(401, 'Unauthenticated.');
        }

        $roleVal = is_object($user->role) ? $user->role->value : (string) $user->role;
        if (!in_array($roleVal, ['system_accountant', 'system_admin'], true) && !Gate::allows('system-accountant')) {
            abort(403, 'Unauthorized.');
        }

        $validated = $request->validate([
            'message' => ['nullable', 'string', 'max:1000'],
        ]);

        $emails = $shop->owners()->pluck('email')->filter()->values();
        abort_if($emails->isEmpty(), 422, 'This shop has no owner with an email address.');

        $license = $shop->license;

        $expiry = null;
        if ($license) {
            if (method_exists($license, 'expiresAt')) {
                try {
                    $expiryVal = $license->expiresAt();
                    $expiry = $expiryVal instanceof \DateTimeInterface
                        ? $expiryVal->format('Y-m-d')
                        : (is_string($expiryVal) ? date('Y-m-d', strtotime($expiryVal)) : null);
                } catch (\Throwable $t) {
                }
            }
            if (!$expiry && isset($license->expires_at)) {
                $expiryVal = $license->expires_at;
                $expiry = $expiryVal instanceof \DateTimeInterface
                    ? $expiryVal->format('Y-m-d')
                    : date('Y-m-d', strtotime($expiryVal));
            }
        }

        $body = $validated['message'] ?? (
            $license
            ? "Your Mom & Pop POS subscription for {$shop->name} ended on {$expiry}. Please make your payment to keep trading without interruption."
            : "Your Mom & Pop POS subscription for {$shop->name} has not been set up yet. Please contact us to activate it."
        );

        foreach ($emails as $email) {
            Mail::raw($body, fn($m) => $m->to($email)->subject("Mom & Pop POS: payment reminder for {$shop->name}"));
        }

        $status = !$license ? 'none' : ($license->isCurrentlyValid() ? 'active' : 'inactive');
        AdminLicenseEvent::create([
            'shop_id' => $shop->id,
            'admin_user_id' => $user->id,
            'action' => 'warning_sent',
            'days' => 0,
            'previous_status' => $status,
            'new_status' => $status,
            'previous_expires_at' => $expiry,
            'new_expires_at' => $expiry,
        ]);

        return response()->json(['sent_to' => $emails->count()]);
    }

    /** Record a payment the accountant has received: adds the paid days. */
    public function recordPayment(Request $request, Shop $shop)
    {
        $user = $request->user();
        if (!$user) {
            abort(401, 'Unauthenticated.');
        }

        $roleVal = is_object($user->role) ? $user->role->value : (string) $user->role;
        if (!in_array($roleVal, ['system_accountant', 'system_admin'], true) && !Gate::allows('system-accountant')) {
            abort(403, 'Unauthorized.');
        }

        $validated = $request->validate([
            'days' => ['required', 'integer', 'min:1', 'max:3650'],
        ]);

        $license = ShopLicensing::extend($shop, (int) $validated['days'], $user, 'payment_recorded');

        $expiry = null;
        if ($license) {
            if (method_exists($license, 'expiresAt')) {
                try {
                    $expiryVal = $license->expiresAt();
                    $expiry = $expiryVal instanceof \DateTimeInterface
                        ? $expiryVal->format('Y-m-d')
                        : (is_string($expiryVal) ? date('Y-m-d', strtotime($expiryVal)) : null);
                } catch (\Throwable $t) {
                }
            }
            if (!$expiry && isset($license->expires_at)) {
                $expiryVal = $license->expires_at;
                $expiry = $expiryVal instanceof \DateTimeInterface
                    ? $expiryVal->format('Y-m-d')
                    : date('Y-m-d', strtotime($expiryVal));
            }
        }

        return response()->json(['expires_at' => $expiry]);
    }

    /** Ask the admin for extra days for a shop outside the normal terms. */
    public function requestException(Request $request, Shop $shop)
    {
        $user = $request->user();
        if (!$user) {
            abort(401, 'Unauthenticated.');
        }

        $roleVal = is_object($user->role) ? $user->role->value : (string) $user->role;
        if (!in_array($roleVal, ['system_accountant', 'system_admin'], true) && !Gate::allows('system-accountant')) {
            abort(403, 'Unauthorized.');
        }

        $validated = $request->validate([
            'days' => ['required', 'integer', 'min:1', 'max:365'],
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ]);

        $exceptionTable = Schema::hasTable('license_exception_requests')
            ? 'license_exception_requests'
            : 'admin_license_exception_requests';

        DB::table($exceptionTable)->insert([
            'shop_id' => $shop->id,
            'requested_by' => $user->id,
            'days' => $validated['days'],
            'reason' => $validated['reason'],
            'status' => 'pending',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return response()->json(['requested' => true], 201);
    }
}
