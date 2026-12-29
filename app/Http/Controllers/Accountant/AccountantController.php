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
use Illuminate\Support\Facades\Mail;

/**
 * The accountant's view of shop accounts: who has paid, who is overdue, and the
 * actions that go with it. Accountants can warn shops, record a payment, and ask
 * the admin for an exception. Only the admin approves exceptions.
 */
class AccountantController extends Controller
{
    public function index(Request $request)
    {
        Gate::authorize('system-accountant');

        $shops = Shop::with(['license', 'owners'])->orderBy('name')->get()->map(function (Shop $shop) {
            $license = $shop->license;
            $status = !$license ? 'none' : ($license->isCurrentlyValid() ? 'active' : 'expired');

            return [
                'id' => $shop->id,
                'name' => $shop->name,
                'owners' => $shop->owners->pluck('email')->values(),
                'status' => $status,
                'expires_at' => $license?->expiresAt()?->toDateString(),
                'days_remaining' => $status === 'active' ? $license->daysRemaining() : null,
                'pending_request' => LicenseExceptionRequest::where('shop_id', $shop->id)
                    ->where('status', 'pending')->exists(),
            ];
        })->values();

        $requests = LicenseExceptionRequest::with('shop:id,name')
            ->where('requested_by', $request->user()->id)
            ->latest()
            ->limit(50)
            ->get()
            ->map(fn ($r) => [
                'id' => $r->id,
                'shop' => $r->shop?->name,
                'days' => $r->days,
                'reason' => $r->reason,
                'status' => $r->status,
                'decision_note' => $r->decision_note,
                'created_at' => optional($r->created_at)->toDateTimeString(),
            ]);

        return response()->json(['shops' => $shops, 'my_requests' => $requests]);
    }

    public function warn(Request $request, Shop $shop)
    {
        Gate::authorize('system-accountant');

        $validated = $request->validate([
            'message' => ['nullable', 'string', 'max:1000'],
        ]);

        $emails = $shop->owners()->pluck('email')->filter()->values();
        abort_if($emails->isEmpty(), 422, 'This shop has no owner with an email address.');

        $license = $shop->license;
        $expiry = $license?->expiresAt()?->toDateString();
        $body = $validated['message'] ?? (
            $license
                ? "Your Mom & Pop POS subscription for {$shop->name} ended on {$expiry}. Please make your payment to keep trading without interruption."
                : "Your Mom & Pop POS subscription for {$shop->name} has not been set up yet. Please contact us to activate it."
        );

        foreach ($emails as $email) {
            Mail::raw($body, fn ($m) => $m->to($email)->subject("Mom & Pop POS: payment reminder for {$shop->name}"));
        }

        $status = !$license ? 'none' : ($license->isCurrentlyValid() ? 'active' : 'inactive');
        AdminLicenseEvent::create([
            'shop_id' => $shop->id,
            'admin_user_id' => $request->user()->id,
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
        Gate::authorize('system-accountant');

        $validated = $request->validate([
            'days' => ['required', 'integer', 'min:1', 'max:3650'],
        ]);

        $license = ShopLicensing::extend($shop, (int) $validated['days'], $request->user(), 'payment_recorded');

        return response()->json(['expires_at' => $license->expiresAt()->toDateString()]);
    }

    /** Ask the admin for extra days for a shop outside the normal terms. */
    public function requestException(Request $request, Shop $shop)
    {
        Gate::authorize('system-accountant');

        $validated = $request->validate([
            'days' => ['required', 'integer', 'min:1', 'max:365'],
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ]);

        DB::table('license_exception_requests')->insert([
            'shop_id' => $shop->id,
            'requested_by' => $request->user()->id,
            'days' => $validated['days'],
            'reason' => $validated['reason'],
            'status' => 'pending',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return response()->json(['requested' => true], 201);
    }
}
