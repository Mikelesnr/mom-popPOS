<?php

namespace Tests\Feature\Sales;

use App\Enums\ShopType;
use App\Enums\UnitType;
use App\Enums\UserRole;
use App\Models\Bottle;
use App\Models\Category;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Recipe;
use App\Models\RecipeIngredient;
use App\Models\Shift;
use App\Models\Shop;
use App\Models\ShotSize;
use App\Models\Stock;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class SyncOrdersTest extends TestCase
{
    use RefreshDatabase;

    private function fixture(): array
    {
        $shop = Shop::create([
            'name' => 'Harare Taproom',
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
        ShotSize::create(['shop_id' => $shop->id, 'size_ml' => 25]);
        $cashier = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::CASHIER]);
        $shift = Shift::create([
            'shop_id' => $shop->id,
            'user_id' => $cashier->id,
            'opened_at' => now(),
        ]);

        $cat = Category::create(['shop_id' => $shop->id, 'name' => 'Drinks', 'slug' => 'drinks', 'is_bar' => true]);
        $unit = Unit::create(['name' => 'Single', 'conversion_rate' => 1, 'type' => UnitType::UNIT]);
        $bottleUnit = Unit::create(['name' => '750ml', 'conversion_rate' => 750, 'type' => UnitType::BOTTLE]);

        return compact('shop', 'cashier', 'shift', 'cat', 'unit', 'bottleUnit');
    }

    private function product(array $f, string $name, float $qty, float $unitCost, bool $bottle = false): Product
    {
        $p = Product::create([
            'shop_id' => $f['shop']->id,
            'category_id' => $f['cat']->id,
            'unit_id' => $bottle ? $f['bottleUnit']->id : $f['unit']->id,
            'name' => $name,
            'cost_price' => $unitCost,
            'selling_price' => 5.00,
        ]);
        Stock::create(['product_id' => $p->id, 'quantity_on_hand' => $qty, 'count' => $qty]);
        $p->costDetails()->create(['unit_cost' => $unitCost]);

        if ($bottle) {
            Bottle::create([
                'product_id' => $p->id,
                'is_weighable' => true,
                'capacity_ml' => 750,
                'tare_weight_g' => 400,
                'gross_weight_g' => 1150,
                'bottle_selling_price' => 45.00,
            ]);
        }

        return $p;
    }

    public function test_sync_orders_deducts_unit_liquor_and_recipe_stock_and_snapshots_cost(): void
    {
        $f = $this->fixture();
        $beer = $this->product($f, 'Castle', 20, 1.10);
        $gin = $this->product($f, 'Gin', 60, 1.50, bottle: true);
        $tonic = $this->product($f, 'Tonic', 15, 0.40);
        $gnt = $this->product($f, 'Gin & Tonic', 0, 0);

        $recipe = Recipe::create([
            'shop_id' => $f['shop']->id,
            'product_id' => $gnt->id,
            'name' => 'Gin & Tonic',
            'is_active' => true,
            'is_bar' => true,
        ]);
        RecipeIngredient::create(['recipe_id' => $recipe->id, 'ingredient_product_id' => $gin->id, 'quantity' => 2]);
        RecipeIngredient::create(['recipe_id' => $recipe->id, 'ingredient_product_id' => $tonic->id, 'quantity' => 1]);

        $orderId = (string) Str::uuid();
        $beerItemId = (string) Str::uuid();
        $gntItemId = (string) Str::uuid();

        $payload = [
            'orders' => [[
                'id' => $orderId,
                'shift_id' => $f['shift']->id,
                'user_id' => $f['cashier']->id,
                'total_amount' => 16.00,
                'payment_method' => 'cash',
                'status' => 'paid',
                'created_at' => now()->toISOString(),
                'items' => [
                    [
                        'id' => $beerItemId,
                        'product_id' => $beer->id,
                        'name' => 'Castle',
                        'quantity' => 2,
                        'unit_price' => 3.00,
                        'subtotal' => 6.00,
                        'metadata' => ['type' => 'unit'],
                    ],
                    [
                        'id' => $gntItemId,
                        'product_id' => $gnt->id,
                        'name' => 'Gin & Tonic',
                        'quantity' => 2,
                        'unit_price' => 5.00,
                        'subtotal' => 10.00,
                        'metadata' => ['type' => 'unit'],
                    ],
                ],
            ]],
        ];

        $this->actingAs($f['cashier'])
            ->postJson('/sales/sync-orders', $payload)
            ->assertOk()
            ->assertJsonPath('message', 'Orders synced successfully');

        // Beer: 20 - 2 = 18
        $this->assertEqualsWithDelta(18.0, (float) $beer->stock->fresh()->quantity_on_hand, 0.001);
        // Gin: 60 - (2 * 2) = 56
        $this->assertEqualsWithDelta(56.0, (float) $gin->stock->fresh()->quantity_on_hand, 0.001);
        // Tonic: 15 - (2 * 1) = 13
        $this->assertEqualsWithDelta(13.0, (float) $tonic->stock->fresh()->quantity_on_hand, 0.001);

        // Cost snapshots at sale time
        $this->assertEqualsWithDelta(1.10, (float) OrderItem::findOrFail($beerItemId)->unit_cost_at_sale, 0.001);
        // 2 * 1.50 + 1 * 0.40 = 3.40
        $this->assertEqualsWithDelta(3.40, (float) OrderItem::findOrFail($gntItemId)->unit_cost_at_sale, 0.001);

        // Retrying the exact same sync payload must NOT deduct stock a second time
        $this->actingAs($f['cashier'])
            ->postJson('/sales/sync-orders', $payload)
            ->assertOk();

        $this->assertEqualsWithDelta(18.0, (float) $beer->stock->fresh()->quantity_on_hand, 0.001);
        $this->assertEqualsWithDelta(56.0, (float) $gin->stock->fresh()->quantity_on_hand, 0.001);
    }

    public function test_sync_orders_rejects_mismatched_or_closed_shift_with_403(): void
    {
        $f = $this->fixture();
        $wrongShiftId = (string) Str::uuid();

        $this->actingAs($f['cashier'])
            ->postJson('/sales/sync-orders', [
                'orders' => [[
                    'id' => (string) Str::uuid(),
                    'shift_id' => $wrongShiftId,
                    'user_id' => $f['cashier']->id,
                    'total_amount' => 5.00,
                    'payment_method' => 'cash',
                    'status' => 'paid',
                    'created_at' => now()->toISOString(),
                    'items' => [],
                ]],
            ])
            ->assertStatus(403);
    }

    public function test_sync_tables_deducts_closed_tables_once_and_skips_deduction_for_voided_tables(): void
    {
        $f = $this->fixture();
        $beer = $this->product($f, 'Lager', 10, 1.00);

        $closedTableId = (string) Str::uuid();
        $voidTableId = (string) Str::uuid();

        $this->actingAs($f['cashier'])
            ->postJson('/sales/sync-tables', [
                'tables' => [
                    [
                        'id' => $closedTableId,
                        'shift_id' => $f['shift']->id,
                        'user_id' => $f['cashier']->id,
                        'name' => 'Patio 1',
                        'total_amount' => 9.00,
                        'payment_method' => ['method' => 'ecocash'],
                        'status' => 'closed',
                        'created_at' => now()->toISOString(),
                        'items' => [[
                            'id' => (string) Str::uuid(),
                            'product_id' => $beer->id,
                            'name' => 'Lager',
                            'quantity' => 3,
                            'unit_price' => 3.00,
                            'subtotal' => 9.00,
                            'metadata' => ['type' => 'unit'],
                        ]],
                    ],
                    [
                        'id' => $voidTableId,
                        'shift_id' => $f['shift']->id,
                        'user_id' => $f['cashier']->id,
                        'name' => 'Patio 2',
                        'total_amount' => 6.00,
                        'payment_method' => null,
                        'status' => 'void',
                        'created_at' => now()->toISOString(),
                        'items' => [[
                            'id' => (string) Str::uuid(),
                            'product_id' => $beer->id,
                            'name' => 'Lager',
                            'quantity' => 2,
                            'unit_price' => 3.00,
                            'subtotal' => 6.00,
                            'metadata' => ['type' => 'unit'],
                        ]],
                    ],
                ],
            ])
            ->assertOk();

        // Only the 3 from the closed table are deducted; the 2 from the voided table are not.
        $this->assertEqualsWithDelta(7.0, (float) $beer->stock->fresh()->quantity_on_hand, 0.001);
        $this->assertDatabaseHas('tables', ['id' => $closedTableId, 'payment_method' => 'ecocash', 'status' => 'closed']);
        $this->assertDatabaseHas('tables', ['id' => $voidTableId, 'status' => 'void']);
    }

    public function test_sync_orders_deducts_shot_double_and_bottle_and_snapshots_bottle_cost(): void
    {
        $f = $this->fixture();
        $gin = $this->product($f, 'Tanqueray', 60, 1.00, bottle: true);
        // Set full bottle cost_price to 30.00 while shot unit_cost is 1.00
        $gin->update(['cost_price' => 30.00]);

        $shotItemId = (string) Str::uuid();
        $doubleItemId = (string) Str::uuid();
        $bottleItemId = (string) Str::uuid();

        $this->actingAs($f['cashier'])
            ->postJson('/sales/sync-orders', [
                'orders' => [[
                    'id' => (string) Str::uuid(),
                    'shift_id' => $f['shift']->id,
                    'user_id' => $f['cashier']->id,
                    'total_amount' => 60.00,
                    'payment_method' => 'cash',
                    'status' => 'paid',
                    'created_at' => now()->toISOString(),
                    'items' => [
                        [
                            'id' => $shotItemId,
                            'product_id' => $gin->id,
                            'name' => 'Tanqueray',
                            'quantity' => 2, // 2 shots
                            'unit_price' => 3.00,
                            'subtotal' => 6.00,
                            'metadata' => ['type' => 'shot'],
                        ],
                        [
                            'id' => $doubleItemId,
                            'product_id' => $gin->id,
                            'name' => 'Tanqueray',
                            'quantity' => 1, // 2 shots
                            'unit_price' => 6.00,
                            'subtotal' => 6.00,
                            'metadata' => ['type' => 'double'],
                        ],
                        [
                            'id' => $bottleItemId,
                            'product_id' => $gin->id,
                            'name' => 'Tanqueray',
                            'quantity' => 1, // 750ml / 25ml = 30 shots
                            'unit_price' => 45.00,
                            'subtotal' => 45.00,
                            'metadata' => ['type' => 'bottle'],
                        ],
                    ],
                ]],
            ])
            ->assertOk();

        // 60 - 2 - 2 - 30 = 26 shots remaining
        $this->assertEqualsWithDelta(26.0, (float) $gin->stock->fresh()->quantity_on_hand, 0.001);
        $this->assertEqualsWithDelta(1.00, (float) OrderItem::findOrFail($shotItemId)->unit_cost_at_sale, 0.001);
        $this->assertEqualsWithDelta(30.00, (float) OrderItem::findOrFail($bottleItemId)->unit_cost_at_sale, 0.001);
    }

    public function test_sync_orders_and_tables_reject_empty_arrays_with_422(): void
    {
        $f = $this->fixture();

        $this->actingAs($f['cashier'])->postJson('/sales/sync-orders', ['orders' => []])->assertStatus(422);
        $this->actingAs($f['cashier'])->postJson('/sales/sync-tables', ['tables' => []])->assertStatus(422);
    }

    public function test_sync_tables_resolves_stale_or_recipe_id_to_recipe_product_and_deducts_ingredients(): void
    {
        $f = $this->fixture();
        $steak = $this->product($f, 'Tbone Steak 250g', 10, 4.00);
        $potatoes = $this->product($f, 'Potatoes 1kg', 10, 1.00);
        $steakAndChips = $this->product($f, 'Steak & Chips', 0, 0);

        $recipe = Recipe::create([
            'shop_id' => $f['shop']->id,
            'product_id' => $steakAndChips->id,
            'name' => 'Steak & Chips',
            'is_active' => true,
            'is_kitchen' => true,
        ]);
        RecipeIngredient::create(['recipe_id' => $recipe->id, 'ingredient_product_id' => $steak->id, 'quantity' => 1]);
        RecipeIngredient::create(['recipe_id' => $recipe->id, 'ingredient_product_id' => $potatoes->id, 'quantity' => 0.3]);

        $staleItemId = (string) Str::uuid();
        $recipeIdItemId = (string) Str::uuid();

        $this->actingAs($f['cashier'])
            ->postJson('/sales/sync-tables', [
                'tables' => [[
                    'id' => (string) Str::uuid(),
                    'shift_id' => $f['shift']->id,
                    'user_id' => $f['cashier']->id,
                    'name' => 'Table 1',
                    'total_amount' => 24.00,
                    'payment_method' => ['method' => 'cash'],
                    'status' => 'closed',
                    'created_at' => now()->toISOString(),
                    'items' => [
                        [
                            'id' => $staleItemId,
                            // Stale pre-reseed product UUID
                            'product_id' => (string) Str::uuid(),
                            'name' => 'Steak & Chips',
                            'quantity' => 1,
                            'unit_price' => 12.00,
                            'subtotal' => 12.00,
                            'metadata' => ['type' => 'unit'],
                        ],
                        [
                            'id' => $recipeIdItemId,
                            // Recipe ID passed instead of product_id
                            'product_id' => $recipe->id,
                            'name' => 'Steak & Chips',
                            'quantity' => 1,
                            'unit_price' => 12.00,
                            'subtotal' => 12.00,
                            'metadata' => ['type' => 'unit'],
                        ],
                    ],
                ]],
            ])
            ->assertOk();

        $this->assertSame($steakAndChips->id, OrderItem::findOrFail($staleItemId)->product_id);
        $this->assertSame($steakAndChips->id, OrderItem::findOrFail($recipeIdItemId)->product_id);
        $this->assertEqualsWithDelta(8.0, (float) $steak->stock->fresh()->quantity_on_hand, 0.001);
        $this->assertEqualsWithDelta(9.4, (float) $potatoes->stock->fresh()->quantity_on_hand, 0.001);
    }
}
