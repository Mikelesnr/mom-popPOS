<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\LicenseExceptionRequest;
use App\Services\ShopLicensing;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/** The admin's list of exception requests from accountants, and the decisions. */
class ExceptionRequestController extends Controller
{
    public function index()
    {
        Gate::authorize('system-admin');

        $rows = LicenseExceptionRequest::with('shop:id,name', 'requester:id,name')
            ->where('status', 'pending')
            ->oldest()
            ->get()
            ->map(fn ($r) => [
                'id' => $r->id,
                'shop' => $r->shop?->name,
                'shop_id' => $r->shop_id,
                'requested_by' => $r->requester?->name,
                'days' => $r->days,
                'reason' => $r->reason,
                'created_at' => optional($r->created_at)->toDateTimeString(),
            ]);

        return response()->json(['requests' => $rows]);
    }

    public function approve(Request $request, LicenseExceptionRequest $exception)
    {
        Gate::authorize('system-admin');
        abort_unless($exception->status === 'pending', 422, 'This request has already been decided.');

        $validated = $request->validate(['decision_note' => ['nullable', 'string', 'max:1000']]);

        DB::transaction(function () use ($exception, $request, $validated) {
            $exception->update([
                'status' => 'approved',
                'decided_by' => $request->user()->id,
                'decided_at' => now(),
                'decision_note' => $validated['decision_note'] ?? null,
            ]);
            ShopLicensing::extend($exception->shop, $exception->days, $request->user(), 'exception_approved');
        });

        return response()->json(['approved' => true]);
    }

    public function deny(Request $request, LicenseExceptionRequest $exception)
    {
        Gate::authorize('system-admin');
        abort_unless($exception->status === 'pending', 422, 'This request has already been decided.');

        $validated = $request->validate(['decision_note' => ['nullable', 'string', 'max:1000']]);

        $exception->update([
            'status' => 'denied',
            'decided_by' => $request->user()->id,
            'decided_at' => now(),
            'decision_note' => $validated['decision_note'] ?? null,
        ]);

        return response()->json(['denied' => true]);
    }
}
