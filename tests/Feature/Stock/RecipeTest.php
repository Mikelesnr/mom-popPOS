<?php

namespace Tests\Feature\Stock;

use App\Enums\ShopType;
use App\Enums\UnitType;
use App\Enums\UserRole;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Shift;
use App\Models\Shop;
use App\Models\Stock;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class RecipeTest extends TestCase
{
    use RefreshDatabase;

    private function fixture(string $name = 'Cocktail Bar'): array
    {
        $shop = Shop::create([
            'name' => $name,
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
        $manager = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::MANAGER]);
        $cashier = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::CASHIER]);
        $cat = Category::create(['shop_id' => $shop->id, 'name' => 'Cocktails', 'slug' => 'cocktails', 'is_bar' => true]);
        $single = Unit::firstOrCreate(['name' => 'Single'], ['conversion_rate' => 1, 'type' => UnitType::UNIT]);

        $rum = Product::create([
            'shop_id' => $shop->id,
            'category_id' => $cat->id,
            'unit_id' => $single->id,
            'name' => 'Rum ' . $name,
            'cost_price' => 1.00,
            'selling_price' => 3.00,
        ]);
        Stock::create(['product_id' => $rum->id, 'quantity_on_hand' => 50, 'count' => 50]);

        $mint = Product::create([
            'shop_id' => $shop->id,
            'category_id' => $cat->id,
            'unit_id' => $single->id,
            'name' => 'Mint ' . $name,
            'cost_price' => 0.25,
            'selling_price' => 0.50,
        ]);
        Stock::create(['product_id' => $mint->id, 'quantity_on_hand' => 50, 'count' => 50]);

        return compact('shop', 'manager', 'cashier', 'cat', 'single', 'rum', 'mint');
    }

    public function test_manager_can_create_update_list_and_delete_unused_recipe(): void
    {
        $f = $this->fixture();

        $res = $this->actingAs($f['manager'])
            ->postJson('/recipes', [
                'category_id' => $f['cat']->id,
                'name' => 'Mojito',
                'selling_price' => 7.50,
                'ingredients' => [
                    ['ingredient_product_id' => $f['rum']->id, 'quantity' => 2],
                    ['ingredient_product_id' => $f['mint']->id, 'quantity' => 4],
                ],
            ])
            ->assertCreated()
            ->assertJsonPath('name', 'Mojito')
            ->assertJsonPath('is_bar', true);

        $recipeId = $res->json('id');
        $productId = $res->json('product_id');

        $this->actingAs($f['manager'])->getJson('/recipes')->assertOk()->assertJsonCount(1);
        $this->actingAs($f['manager'])->getJson("/recipes/{$recipeId}")->assertOk()->assertJsonPath('id', $recipeId);

        // Duplicate recipe name blocked
        $this->actingAs($f['manager'])
            ->postJson('/recipes', [
                'category_id' => $f['cat']->id,
                'name' => 'Mojito',
                'selling_price' => 8.00,
                'ingredients' => [['ingredient_product_id' => $f['rum']->id, 'quantity' => 1]],
            ])
            ->assertStatus(422);

        // Update recipe mirrors onto pseudo-product
        $this->actingAs($f['manager'])
            ->putJson("/recipes/{$recipeId}", [
                'name' => 'Classic Mojito',
                'selling_price' => 8.50,
                'is_active' => false,
            ])
            ->assertOk()
            ->assertJsonPath('name', 'Classic Mojito')
            ->assertJsonPath('is_active', false);

        $this->assertDatabaseHas('products', [
            'id' => $productId,
            'name' => 'Classic Mojito',
            'selling_price' => 8.50,
            'is_sellable' => false,
        ]);

        // Delete unused recipe removes both recipe and pseudo-product
        $this->actingAs($f['manager'])
            ->deleteJson("/recipes/{$recipeId}")
            ->assertNoContent();

        $this->assertDatabaseMissing('recipes', ['id' => $recipeId]);
        $this->assertDatabaseMissing('products', ['id' => $productId]);
    }

    public function test_recipe_with_sales_cannot_be_hard_deleted_and_cross_shop_is_forbidden(): void
    {
        $a = $this->fixture('Shop A');
        $b = $this->fixture('Shop B');

        // Cashiers cannot access recipes
        $this->actingAs($a['cashier'])->getJson('/recipes')->assertForbidden();

        // Foreign ingredient rejected
        $this->actingAs($a['manager'])
            ->postJson('/recipes', [
                'category_id' => $a['cat']->id,
                'name' => 'Cross Shop Drink',
                'selling_price' => 5.00,
                'ingredients' => [['ingredient_product_id' => $b['rum']->id, 'quantity' => 1]],
            ])
            ->assertStatus(422);

        $created = $this->actingAs($a['manager'])
            ->postJson('/recipes', [
                'category_id' => $a['cat']->id,
                'name' => 'Sold Cocktail',
                'selling_price' => 6.00,
                'ingredients' => [['ingredient_product_id' => $a['rum']->id, 'quantity' => 2]],
            ])
            ->assertCreated();

        $recipeId = $created->json('id');
        $productId = $created->json('product_id');

        // Other shop's manager cannot view or edit
        $this->actingAs($b['manager'])->getJson("/recipes/{$recipeId}")->assertForbidden();
        $this->actingAs($b['manager'])->putJson("/recipes/{$recipeId}", ['name' => 'Stolen'])->assertForbidden();

        // Record a sale for this recipe's pseudo-product
        $shift = Shift::create(['shop_id' => $a['shop']->id, 'user_id' => $a['manager']->id, 'opened_at' => now()]);
        $order = Order::create([
            'id' => (string) Str::uuid(),
            'shift_id' => $shift->id,
            'user_id' => $a['manager']->id,
            'total_amount' => 6.00,
            'payment_method' => 'cash',
            'status' => 'paid',
        ]);
        OrderItem::create([
            'id' => (string) Str::uuid(),
            'orderable_id' => $order->id,
            'orderable_type' => Order::class,
            'product_id' => $productId,
            'name' => 'Sold Cocktail',
            'quantity' => 1,
            'unit_price' => 6.00,
            'subtotal' => 6.00,
            'metadata' => 'unit',
        ]);

        // Deleting a sold recipe returns 409 Conflict
        $this->actingAs($a['manager'])
            ->deleteJson("/recipes/{$recipeId}")
            ->assertStatus(409);
    }
}
