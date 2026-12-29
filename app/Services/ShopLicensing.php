<?php

namespace App\Services;

use App\Models\AdminLicenseEvent;
use App\Models\Shop;
use App\Models\ShopLicense;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Adds paid days to a shop's licence. A shop has one licence row whose expiry is
 * paid_date + duration_days, so new days are added to whatever time is left.
 * Every change is recorded in admin_license_events.
 */
class ShopLicensing
{
    public static function extend(Shop $shop, int $days, User $by, string $action): ShopLicense
    {
        return DB::transaction(function () use ($shop, $days, $by, $action) {
            $previous = ShopLicense::where('shop_id', $shop->id)->first();
            $previousStatus = $previous?->isCurrentlyValid() ? 'active' : ($previous ? 'inactive' : 'none');
            $previousExpiry = $previous?->expiresAt()?->toDateString();

            $remaining = $previous && $previous->isCurrentlyValid() ? max(0, $previous->daysRemaining()) : 0;

            $license = ShopLicense::updateOrCreate(
                ['shop_id' => $shop->id],
                [
                    'paid_date' => now()->toDateString(),
                    'duration_days' => $remaining + $days,
                    'paid_status' => true,
                ],
            )->fresh();

            AdminLicenseEvent::create([
                'shop_id' => $shop->id,
                'admin_user_id' => $by->id,
                'action' => $action,
                'days' => $days,
                'previous_status' => $previousStatus,
                'new_status' => 'active',
                'previous_expires_at' => $previousExpiry,
                'new_expires_at' => $license->expiresAt()->toDateString(),
            ]);

            return $license;
        });
    }
}
