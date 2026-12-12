<?php

namespace Tests\Unit\Services;

use App\Enums\ShopType;
use App\Enums\UnitType;
use App\Models\Shop;
use App\Models\ShotSize;
use App\Models\Unit;
use App\Models\User;
use App\Services\UnitPrice;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UnitPriceTest extends TestCase
{
    use RefreshDatabase;

    public function test_calculates_pack_unit_cost_by_dividing_by_conversion_rate(): void
    {
        $unit = Unit::create([
            'name' => 'Case of 24',
            'conversion_rate' => 24,
            'type' => UnitType::UNIT,
        ]);

        $service = app(UnitPrice::class);

        $this->assertEqualsWithDelta(1.25, $service->calculateUnitCost(30.0, $unit->id, false), 0.0001);
    }

    public function test_calculates_bottle_shot_cost_using_shop_shot_size(): void
    {
        $shop = Shop::create([
            'name' => 'Bar A',
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
        ShotSize::create(['shop_id' => $shop->id, 'size_ml' => 25]);
        $user = User::factory()->create(['shop_id' => $shop->id]);
        $this->actingAs($user);

        $bottleUnit = Unit::create([
            'name' => '750ml Bottle',
            'conversion_rate' => 750,
            'type' => UnitType::BOTTLE,
        ]);

        $service = app(UnitPrice::class);
        // 750 / 25 = 30 shots; $30 / 30 = $1.00 per shot
        $this->assertEqualsWithDelta(1.0, $service->calculateUnitCost(30.0, $bottleUnit->id, true), 0.0001);
    }

    public function test_falls_back_to_25ml_shot_when_shop_has_no_shot_size_configured(): void
    {
        $shop = Shop::create([
            'name' => 'Bar No ShotConfig',
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
        $user = User::factory()->create(['shop_id' => $shop->id]);
        $this->actingAs($user);

        $bottleUnit = Unit::create([
            'name' => '750ml Bottle',
            'conversion_rate' => 750,
            'type' => UnitType::BOTTLE,
        ]);

        $service = app(UnitPrice::class);
        $this->assertEqualsWithDelta(1.5, $service->calculateUnitCost(45.0, $bottleUnit->id, true), 0.0001);
    }

    public function test_returns_cost_price_unchanged_when_conversion_rate_is_zero(): void
    {
        $unit = Unit::create([
            'name' => 'Zero Unit',
            'conversion_rate' => 0,
            'type' => UnitType::UNIT,
        ]);

        $service = app(UnitPrice::class);

        $this->assertSame(19.5, $service->calculateUnitCost(19.5, $unit->id, false));
    }
}
