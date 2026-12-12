<?php

namespace Tests\Unit\Services;

use App\Enums\ShopType;
use App\Enums\UnitType;
use App\Models\Category;
use App\Models\Shop;
use App\Models\ShotSize;
use App\Models\Unit;
use App\Models\User;
use App\Services\BottleProductCreator;
use App\Services\BottleProductUpdater;
use App\Services\ProductUpdater;
use App\Services\UnitProductCreator;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProductLifecycleServicesTest extends TestCase
{
    use RefreshDatabase;

    private function context(): array
    {
        $shop = Shop::create([
            'name' => 'Central Bar',
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
        ShotSize::create(['shop_id' => $shop->id, 'size_ml' => 25]);
        $user = User::factory()->create(['shop_id' => $shop->id]);
        $this->actingAs($user);

        $cat = Category::create(['shop_id' => $shop->id, 'name' => 'General', 'slug' => 'general']);
        $packUnit = Unit::create(['name' => 'Case of 12', 'conversion_rate' => 12, 'type' => UnitType::UNIT]);
        $bottleUnit = Unit::create(['name' => '750ml Bottle', 'conversion_rate' => 750, 'type' => UnitType::BOTTLE]);

        return compact('shop', 'cat', 'packUnit', 'bottleUnit');
    }

    public function test_creates_and_updates_unit_product_with_stock_and_cost(): void
    {
        $ctx = $this->context();
        $creator = app(UnitProductCreator::class);
        $updater = app(ProductUpdater::class);

        $product = $creator->create([
            'name' => 'Castle Can',
            'category_id' => $ctx['cat']->id,
            'unit_id' => $ctx['packUnit']->id,
            'cost_price' => 12.00,
            'selling_price' => 2.00,
            'is_perishable' => false,
        ], $ctx['shop']->id);

        $this->assertNotNull($product->stock);
        $this->assertEqualsWithDelta(1.00, (float) $product->costDetails->unit_cost, 0.01);

        $updater->update($product, [
            'name' => 'Castle Can 330ml',
            'category_id' => $ctx['cat']->id,
            'unit_id' => $ctx['packUnit']->id,
            'cost_price' => 24.00,
            'selling_price' => 2.50,
            'is_perishable' => true,
        ]);

        $product->refresh();
        $this->assertSame('Castle Can 330ml', $product->name);
        $this->assertTrue($product->is_perishable);
        $this->assertEqualsWithDelta(2.00, (float) $product->costDetails->unit_cost, 0.01);
    }

    public function test_creates_and_updates_bottle_product_and_removes_bottle_when_converted_to_unit(): void
    {
        $ctx = $this->context();
        $creator = app(BottleProductCreator::class);
        $bottleUpdater = app(BottleProductUpdater::class);
        $unitUpdater = app(ProductUpdater::class);

        $product = $creator->create([
            'name' => 'Jameson',
            'category_id' => $ctx['cat']->id,
            'unit_id' => $ctx['bottleUnit']->id,
            'cost_price' => 30.00,
            'selling_price' => 3.00,
            'bottle' => [
                'capacity_ml' => 750,
                'tare_weight_g' => 420,
                'gross_weight_g' => 1170,
                'bottle_selling_price' => 55.00,
            ],
        ], $ctx['shop']->id);

        $this->assertNotNull($product->bottle);
        // 750ml / 25ml = 30 shots; $30 / 30 = $1.00
        $this->assertEqualsWithDelta(1.00, (float) $product->costDetails->unit_cost, 0.01);

        $bottleUpdater->update($product, [
            'name' => 'Jameson Reserve',
            'category_id' => $ctx['cat']->id,
            'unit_id' => $ctx['bottleUnit']->id,
            'cost_price' => 60.00,
            'selling_price' => 4.00,
            'bottle' => [
                'capacity_ml' => 750,
                'tare_weight_g' => 420,
                'gross_weight_g' => 1170,
                'bottle_selling_price' => 80.00,
            ],
        ]);
        $this->assertEqualsWithDelta(2.00, (float) $product->fresh()->costDetails->unit_cost, 0.01);

        // Converting to standard unit removes orphaned bottle config
        $unitUpdater->update($product, [
            'name' => 'Jameson Mini',
            'category_id' => $ctx['cat']->id,
            'unit_id' => $ctx['packUnit']->id,
            'cost_price' => 24.00,
            'selling_price' => 3.00,
        ]);
        $this->assertNull($product->fresh()->bottle);
    }
}
