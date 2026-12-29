<?php

namespace App\Http\Middleware;

use App\Models\ShopDevice;
use Closure;
use Illuminate\Http\Request;

/**
 * Refuses sales uploads from a device that management has removed. The device
 * says who it is in the X-Device-Id header, so a removed device cannot send
 * sales even if it is still working offline.
 */
class RefuseBlacklistedDevice
{
    public function handle(Request $request, Closure $next)
    {
        $deviceId = $request->header('X-Device-Id');

        if ($deviceId && ShopDevice::query()
            ->whereKey($deviceId)
            ->whereNotNull('blacklisted_at')
            ->exists()) {
            return response()->json([
                'error' => 'device_blacklisted',
                'message' => 'This device has been removed from the shop.',
            ], 403);
        }

        return $next($request);
    }
}
