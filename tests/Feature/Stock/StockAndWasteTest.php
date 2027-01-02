<?php

namespace Tests\Feature\Stock;

use App\Enums\ShopType;
use App\Enums\UnitType;
use App\Enums\UserRole;
use App\Models\Category;
use App\Models\Product;
use App\Models\Shift;
use App\Models\Shop;
use App\Models\ShotSize;
use App\Models\Stock;
use App\Models\StockVariance;
use App\Models\Unit;
use App\Models\User;
use App\Models\WasteLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StockAndWasteTest extends TestCase
{
    use RefreshDatabase;

    private function fixture(): array
    {
        $shop = Shop::create([
            'name' => 'Stock Shop',
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
        ShotSize::create(['shop_id' => $shop->id, 'size_ml' => 25]);
        $manager = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::MANAGER]);
        $shift = Shift::create(['shop_id' => $shop->id, 'user_id' => $manager->id, 'opened_at' => now()]);
        $cat = Category::create(['shop_id' => $shop->id, 'name' => 'Beers', 'slug' => 'beers']);
        $packUnit = Unit::create(['name' => 'Crate 12', 'conversion_rate' => 12, 'type' => UnitType::UNIT]);
        $bottleUnit = Unit::create(['name' => '750ml Bottle', 'conversion_rate' => 750, 'type' => UnitType::BOTTLE]);

        return compact('shop', 'manager', 'shift', 'cat', 'packUnit', 'bottleUnit');
    }

    public function test_manager_can_create_unit_and_bottle_products(): void
    {
        $f = $this->fixture();

        $this->actingAs($f['manager'])
            ->post('/stock/create-product', [
                'name' => 'Zambezi Lager',
                'category_id' => $f['cat']->id,
                'unit_id' => $f['packUnit']->id,
                'cost_price' => 18.00,
                'selling_price' => 2.50,
                'is_perishable' => false,
                'is_bottle' => false,
            ])
            ->assertRedirect();

        $unitProduct = Product::where('name', 'Zambezi Lager')->firstOrFail();
        $this->assertEqualsWithDelta(1.50, (float) $unitProduct->costDetails->unit_cost, 0.01);

        $this->actingAs($f['manager'])
            ->post('/stock/create-product', [
                'name' => 'Absolut Vodka',
                'category_id' => $f['cat']->id,
                'unit_id' => $f['bottleUnit']->id,
                'cost_price' => 30.00,
                'selling_price' => 3.00,
                'is_perishable' => false,
                'is_bottle' => true,
                'bottle' => [
                    'capacity_ml' => 750,
                    'tare_weight_g' => 450,
                    'gross_weight_g' => 1200,
                    'bottle_selling_price' => 60.00,
                ],
            ])
            ->assertRedirect();

        $bottleProduct = Product::where('name', 'Absolut Vodka')->firstOrFail();
        $this->assertNotNull($bottleProduct->bottle);
        $this->assertEqualsWithDelta(1.00, (float) $bottleProduct->costDetails->unit_cost, 0.01);
    }

    public function test_manager_can_update_product_and_discontinue_stock(): void
    {
        $f = $this->fixture();
        $product = Product::create([
            'shop_id' => $f['shop']->id,
            'category_id' => $f['cat']->id,
            'unit_id' => $f['packUnit']->id,
            'name' => 'Old Soda',
            'cost_price' => 12.00,
            'selling_price' => 1.50,
        ]);
        $stock = Stock::create(['product_id' => $product->id, 'quantity_on_hand' => 12, 'count' => 12]);

        $this->actingAs($f['manager'])
            ->put("/stock/update-product/{$product->id}", [
                'name' => 'New Soda',
                'category_id' => $f['cat']->id,
                'unit_id' => $f['packUnit']->id,
                'cost_price' => 24.00,
                'selling_price' => 2.50,
                'is_perishable' => false,
                'is_bottle' => false,
            ])
            ->assertRedirect(route('dashboard'));

        $this->assertSame('New Soda', $product->fresh()->name);

        $this->actingAs($f['manager'])
            ->delete("/stock/delete-product/{$stock->id}")
            ->assertRedirect();

        $this->assertNull(Stock::find($stock->id));
    }

    public function test_bulk_add_stock_converts_packs_and_bottles_and_skips_other_shops(): void
    {
        $f = $this->fixture();

        $beer = Product::create([
            'shop_id' => $f['shop']->id,
            'category_id' => $f['cat']->id,
            'unit_id' => $f['packUnit']->id,
            'name' => 'Beer Crate',
            'cost_price' => 12.00,
            'selling_price' => 2.00,
        ]);
        Stock::create(['product_id' => $beer->id, 'quantity_on_hand' => 0, 'count' => 0]);

        $whisky = Product::create([
            'shop_id' => $f['shop']->id,
            'category_id' => $f['cat']->id,
            'unit_id' => $f['bottleUnit']->id,
            'name' => 'Whisky',
            'cost_price' => 30.00,
            'selling_price' => 3.00,
        ]);
        Stock::create(['product_id' => $whisky->id, 'quantity_on_hand' => 0, 'count' => 0]);
        $whisky->bottle()->create([
            'is_weighable' => true,
            'capacity_ml' => 750,
            'tare_weight_g' => 450,
            'gross_weight_g' => 1200,
        ]);

        $otherShop = Shop::create([
            'name' => 'Other Shop',
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
        $otherCat = Category::create(['shop_id' => $otherShop->id, 'name' => 'Other', 'slug' => 'other']);
        $foreignProduct = Product::create([
            'shop_id' => $otherShop->id,
            'category_id' => $otherCat->id,
            'unit_id' => $f['packUnit']->id,
            'name' => 'Foreign Beer',
            'cost_price' => 12.00,
            'selling_price' => 2.00,
        ]);
        Stock::create(['product_id' => $foreignProduct->id, 'quantity_on_hand' => 5, 'count' => 5]);

        $res = $this->actingAs($f['manager'])
            ->putJson('/stock/add-stock/', [
                'updates' => [
                    ['product_id' => $beer->id, 'added_quantity' => 2],        // 2 * 12 = 24
                    ['product_id' => $whisky->id, 'added_quantity' => 2],      // 2 * (750/25=30) = 60
                    ['product_id' => $foreignProduct->id, 'added_quantity' => 5], // skipped
                ],
            ])
            ->assertOk()
            ->assertJsonPath('synced_count', 2);

        $this->assertCount(1, $res->json('errors'));
        $this->assertEqualsWithDelta(24.0, (float) $beer->stock->fresh()->quantity_on_hand, 0.001);
        $this->assertEqualsWithDelta(60.0, (float) $whisky->stock->fresh()->quantity_on_hand, 0.001);
        $this->assertEqualsWithDelta(5.0, (float) $foreignProduct->stock->fresh()->quantity_on_hand, 0.001);

        // Fractional unit additions (e.g. 1.5kg ingredient) should preserve decimals
        $singleUnit = Unit::create(['name' => 'Single', 'conversion_rate' => 1, 'type' => UnitType::UNIT]);
        $potatoes = Product::create([
            'shop_id' => $f['shop']->id,
            'category_id' => $f['cat']->id,
            'unit_id' => $singleUnit->id,
            'name' => 'Potatoes 1kg',
            'cost_price' => 1.20,
            'selling_price' => 0,
        ]);
        Stock::create(['product_id' => $potatoes->id, 'quantity_on_hand' => 0, 'count' => 0]);

        $this->actingAs($f['manager'])
            ->putJson('/stock/add-stock/', [
                'updates' => [
                    ['product_id' => $potatoes->id, 'added_quantity' => 1.5],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('synced_count', 1);

        $this->assertEqualsWithDelta(1.5, (float) $potatoes->stock->fresh()->quantity_on_hand, 0.001);
    }

    public function test_reconcile_records_variances_only_for_mismatched_counts(): void
    {
        $f = $this->fixture();

        $matched = Product::create([
            'shop_id' => $f['shop']->id,
            'category_id' => $f['cat']->id,
            'unit_id' => $f['packUnit']->id,
            'name' => 'Matched Item',
            'cost_price' => 12.00,
            'selling_price' => 2.00,
        ]);
        Stock::create(['product_id' => $matched->id, 'quantity_on_hand' => 10, 'count' => 0]);

        $short = Product::create([
            'shop_id' => $f['shop']->id,
            'category_id' => $f['cat']->id,
            'unit_id' => $f['packUnit']->id,
            'name' => 'Short Item',
            'cost_price' => 12.00,
            'selling_price' => 2.00,
        ]);
        Stock::create(['product_id' => $short->id, 'quantity_on_hand' => 10, 'count' => 0]);

        $this->actingAs($f['manager'])
            ->postJson('/stock/count/reconcile', [
                'counts' => [
                    ['product_id' => $matched->id, 'quantity_total_base_units' => 10],
                    ['product_id' => $short->id, 'quantity_total_base_units' => 7],
                ],
            ])
            ->assertOk()
            ->assertJsonPath('processed_items', 2)
            ->assertJsonPath('updated_variances', 1);

        $this->assertSame(1, StockVariance::count());
        $variance = StockVariance::firstOrFail();
        $this->assertSame($short->id, $variance->product_id);
        $this->assertEqualsWithDelta(-3.0, (float) $variance->variance, 0.001);
        $this->assertEqualsWithDelta(7.0, (float) $short->stock->fresh()->quantity_on_hand, 0.001);
    }

    public function test_waste_log_records_entry_and_deducts_stock(): void
    {
        $f = $this->fixture();
        $beer = Product::create([
            'shop_id' => $f['shop']->id,
            'category_id' => $f['cat']->id,
            'unit_id' => $f['packUnit']->id,
            'name' => 'Spilled Beer',
            'cost_price' => 12.00,
            'selling_price' => 2.00,
        ]);
        Stock::create(['product_id' => $beer->id, 'quantity_on_hand' => 20, 'count' => 20]);

        $this->actingAs($f['manager'])
            ->post('/stock/waste', [
                'product_id' => $beer->id,
                'quantity' => 3,
                'reason' => 'Broken bottle',
                'metadata' => 'unit',
            ])
            ->assertRedirect();

        $this->assertSame(1, WasteLog::count());
        $this->assertEqualsWithDelta(17.0, (float) $beer->stock->fresh()->quantity_on_hand, 0.001);
    }

    public function test_inventory_units_index_and_destroy_endpoints(): void
    {
        $f = $this->fixture();

        $this->actingAs($f['manager'])
            ->getJson('/inventory/units')
            ->assertOk()
            ->assertJsonCount(2);

        $tempUnit = Unit::create([
            'name' => 'Six Pack',
            'conversion_rate' => 6,
            'type' => UnitType::UNIT,
        ]);

        $this->actingAs($f['manager'])
            ->deleteJson("/inventory/units/{$tempUnit->id}")
            ->assertNoContent();

        $this->assertDatabaseMissing('units', ['id' => $tempUnit->id]);
    }

    public function test_barcode_is_optional_unique_per_shop_and_kept_on_stock_adds(): void
    {
        $f = $this->fixture();
        $base = [
            'category_id' => $f['cat']->id,
            'unit_id' => $f['packUnit']->id,
            'cost_price' => 18,
            'selling_price' => 2.5,
            'is_bottle' => false,
        ];

        $this->actingAs($f['manager']);
        $this->post('/stock/create-product', ['name' => 'Loose A', 'barcode' => ''] + $base);
        $this->post('/stock/create-product', ['name' => 'Loose B'] + $base);
        $this->post('/stock/create-product', ['name' => 'Cola', 'barcode' => '0012345'] + $base);
        $this->post('/stock/create-product', ['name' => 'Copy', 'barcode' => '0012345'] + $base)
            ->assertSessionHasErrors('barcode');

        $this->assertSame(3, Product::count());
        $cola = Product::where('name', 'Cola')->firstOrFail();

        $this->putJson('/stock/add-stock', [
            'updates' => [['product_id' => $cola->id, 'added_quantity' => 1]],
        ])->assertOk();
        $this->assertSame('0012345', $cola->fresh()->barcode);
    }

    public function test_editing_a_product_from_the_dashboard_redirects_with_303(): void
    {
        $f = $this->fixture();
        $this->actingAs($f['manager']);
        $this->post('/stock/create-product', $data = [
            'name' => 'Cola', 'category_id' => $f['cat']->id, 'unit_id' => $f['packUnit']->id,
            'cost_price' => 1, 'selling_price' => 2, 'is_bottle' => false,
        ]);
        $product = Product::firstOrFail();

        // A 302 would make the browser repeat the PUT against /dashboard.
        $this->put("/stock/update-product/{$product->id}", ['barcode' => '12345'] + $data, ['X-Inertia' => 'true'])
            ->assertStatus(303);
        $this->assertSame('12345', $product->fresh()->barcode);
    }
}
