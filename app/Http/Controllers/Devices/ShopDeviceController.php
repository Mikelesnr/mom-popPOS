<?php

namespace App\Http\Controllers\Devices;

use App\Http\Controllers\Controller;
use App\Models\Shop;
use App\Models\ShopDevice;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Gate;

/**
 * Management's view of the devices in a shop: who has them, whether they are
 * online, when they last synced, and removing them.
 *
 * Owners, shop managers and managers can use these (gate "management" with the
 * shop). IT staff get their own screens later.
 */
class ShopDeviceController extends Controller
{
    public function index(Request $request, Shop $shop)
    {
        Gate::authorize('management', $shop->id);

        $devices = ShopDevice::query()
            ->where('shop_id', $shop->id)
            ->orderByDesc('last_seen_at')
            ->get()
            ->map(fn (ShopDevice $d) => [
                'device_id' => $d->device_id,
                'name' => $d->name,
                'user_name' => $d->user_name,
                'is_kitchen' => $d->is_kitchen,
                'is_bar' => $d->is_bar,
                'can_print' => $d->can_print,
                'online' => $d->isOnline(),
                'last_seen_at' => optional($d->last_seen_at)->toIso8601String(),
                'last_sync_at' => optional($d->last_sync_at)->toIso8601String(),
                'removed' => $d->isBlacklisted(),
            ])
            ->values();

        return response()->json(['devices' => $devices]);
    }

    /**
     * Remove a device from the shop. It is blacklisted: the next time it talks
     * to the server (poll or sales upload) it is refused and clears its shop data.
     */
    public function wipe(Request $request, Shop $shop, string $device)
    {
        Gate::authorize('management', $shop->id);

        $row = ShopDevice::query()
            ->where('shop_id', $shop->id)
            ->whereKey($device)
            ->firstOrFail();

        $row->update([
            'blacklisted_at' => now(),
            'blacklisted_by' => $request->user()->id,
        ]);

        // Drop its presence and any waiting set-up messages straight away.
        Cache::forget("mesh:{$shop->id}:presence:{$device}");
        Cache::forget("mesh:{$shop->id}:mail:{$device}");

        return response()->json(['removed' => true, 'device_id' => $device]);
    }

    /**
     * Reactivate a previously deactivated device so it can poll and sync again.
     */
    public function reactivate(Request $request, Shop $shop, string $device)
    {
        Gate::authorize('management', $shop->id);

        $row = ShopDevice::query()
            ->where('shop_id', $shop->id)
            ->whereKey($device)
            ->firstOrFail();

        $row->update([
            'blacklisted_at' => null,
            'blacklisted_by' => null,
        ]);

        return response()->json([
            'reactivated' => true,
            'removed' => false,
            'device_id' => $device,
        ]);
    }
}
