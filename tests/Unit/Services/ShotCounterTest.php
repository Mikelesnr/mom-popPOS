<?php

namespace Tests\Unit\Services;

use App\Enums\ShopType;
use App\Models\Shop;
use App\Models\ShotSize;
use App\Services\ShotCounter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ShotCounterTest extends TestCase
{
    use RefreshDatabase;

    private function makeBarShop(int $shotSizeMl = 25): Shop
    {
        $shop = Shop::create([
            'name' => 'Test Bar',
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
        ShotSize::create(['shop_id' => $shop->id, 'size_ml' => $shotSizeMl]);

        return $shop;
    }

    public function test_calculates_remaining_shots_from_measured_bottle_weight(): void
    {
        $shop = $this->makeBarShop(25);
        $counter = app(ShotCounter::class);

        // 750ml / 25ml = 30 max shots. Empty 400g, full 1150g => 750g liquid.
        // Half full (775g) => 0.5 * 30 = 15 shots.
        $this->assertSame(15, $counter->calculateCurrentShots($shop, 1150, 400, 775, 750));
        $this->assertSame(30, $counter->calculateCurrentShots($shop, 1150, 400, 1150, 750));
    }

    public function test_clamps_to_zero_when_measured_weight_is_below_empty_or_invalid_weights(): void
    {
        $shop = $this->makeBarShop(25);
        $counter = app(ShotCounter::class);

        $this->assertSame(0, $counter->calculateCurrentShots($shop, 1150, 400, 350, 750));
        $this->assertSame(0, $counter->calculateCurrentShots($shop, 400, 400, 400, 750));
        $this->assertSame(0, $counter->calculateCurrentShots($shop, 300, 400, 350, 750));
    }
}
