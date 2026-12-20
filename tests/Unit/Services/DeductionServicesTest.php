<?php

namespace Tests\Unit\Services;

use App\Enums\ShopType;
use App\Enums\UnitType;
use App\Models\Bottle;
use App\Models\Category;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Recipe;
use App\Models\RecipeIngredient;
use App\Models\Shop;
use App\Models\ShotSize;
use App\Models\Stock;
use App\Models\Unit;
use App\Services\DeductionRouter;
use App\Services\LiquorDeductionService;
use App\Services\RecipeDeductionService;
use App\Services\UnitDeductionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DeductionServicesTest extends TestCase
{
    use RefreshDatabase;

    private function fixture(): array
    {
        $shop = Shop::create([
            'name' => 'Bar Fixture',
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
        ShotSize::create(['shop_id' => $shop->id, 'size_ml' => 25]);
        $cat = Category::create(['shop_id' => $shop->id, 'name' => 'Drinks', 'slug' => 'drinks']);
        $unit = Unit::create(['name' => 'Single', 'conversion_rate' => 1, 'type' => UnitType::UNIT]);
        $bottleUnit = Unit::create(['name' => '750ml', 'conversion_rate' => 750, 'type' => UnitType::BOTTLE]);

        return compact('shop', 'cat', 'unit', 'bottleUnit');
    }

    private function makeProduct(array $f, string $name, float $onHand, bool $isBottle = false, float $unitCost = 1.0): Product
    {
        $product = Product::create([
            'shop_id' => $f['shop']->id,
            'category_id' => $f['cat']->id,
            'unit_id' => $isBottle ? $f['bottleUnit']->id : $f['unit']->id,
            'name' => $name,
            'cost_price' => $unitCost,
            'selling_price' => 5.00,
        ]);

        Stock::create(['product_id' => $product->id, 'quantity_on_hand' => $onHand, 'count' => $onHand]);
        $product->costDetails()->create(['unit_cost' => $unitCost]);

        if ($isBottle) {
            Bottle::create([
                'product_id' => $product->id,
                'is_weighable' => true,
                'capacity_ml' => 750,
                'tare_weight_g' => 400,
                'gross_weight_g' => 1150,
                'bottle_selling_price' => 40.00,
            ]);
        }

        return $product;
    }

    public function test_unit_deduction_decrements_stock_one_to_one(): void
    {
        $f = $this->fixture();
        $beer = $this->makeProduct($f, 'Castle Lager', 20);

        $item = new OrderItem(['product_id' => $beer->id, 'quantity' => 3]);
        app(UnitDeductionService::class)->deduct($item, 'unit');

        $this->assertEqualsWithDelta(17.0, (float) $beer->stock->fresh()->quantity_on_hand, 0.001);
    }

    public function test_liquor_deduction_handles_shot_double_and_full_bottle(): void
    {
        $f = $this->fixture();
        $gin = $this->makeProduct($f, 'Gin', 60, isBottle: true);

        $liquor = app(LiquorDeductionService::class);

        $liquor->deduct(new OrderItem(['product_id' => $gin->id, 'quantity' => 2]), 'shot');
        $this->assertEqualsWithDelta(58.0, (float) $gin->stock->fresh()->quantity_on_hand, 0.001);

        $liquor->deduct(new OrderItem(['product_id' => $gin->id, 'quantity' => 3]), 'double');
        $this->assertEqualsWithDelta(52.0, (float) $gin->stock->fresh()->quantity_on_hand, 0.001);

        // 750ml / 25ml = 30 shots per bottle
        $liquor->deduct(new OrderItem(['product_id' => $gin->id, 'quantity' => 1]), 'bottle');
        $this->assertEqualsWithDelta(22.0, (float) $gin->stock->fresh()->quantity_on_hand, 0.001);
    }

    public function test_recipe_deduction_deducts_all_ingredients_and_computes_recipe_cost(): void
    {
        $f = $this->fixture();
        $rum = $this->makeProduct($f, 'White Rum', 30, isBottle: true, unitCost: 1.50);
        $cola = $this->makeProduct($f, 'Cola', 24, isBottle: false, unitCost: 0.50);
        $cocktail = $this->makeProduct($f, 'Rum & Coke', 0, isBottle: false, unitCost: 0);

        $recipe = Recipe::create([
            'shop_id' => $f['shop']->id,
            'product_id' => $cocktail->id,
            'name' => 'Rum & Coke',
            'is_active' => true,
            'is_bar' => true,
            'is_kitchen' => false,
        ]);
        RecipeIngredient::create(['recipe_id' => $recipe->id, 'ingredient_product_id' => $rum->id, 'quantity' => 2]);
        RecipeIngredient::create(['recipe_id' => $recipe->id, 'ingredient_product_id' => $cola->id, 'quantity' => 1]);

        $service = app(RecipeDeductionService::class);
        $this->assertTrue($service->hasRecipe($cocktail->id));

        // 2 * 1.50 + 1 * 0.50 = 3.50
        $this->assertEqualsWithDelta(3.50, $service->costForProduct($cocktail->fresh('recipe')), 0.001);

        // Selling 3 cocktails deducts 6 rum shots and 3 colas
        app(DeductionRouter::class)->route(new OrderItem(['product_id' => $cocktail->id, 'quantity' => 3]), 'unit');

        $this->assertEqualsWithDelta(24.0, (float) $rum->stock->fresh()->quantity_on_hand, 0.001);
        $this->assertEqualsWithDelta(21.0, (float) $cola->stock->fresh()->quantity_on_hand, 0.001);
    }

    public function test_inactive_recipe_falls_back_to_direct_unit_deduction_via_router(): void
    {
        $f = $this->fixture();
        $dish = $this->makeProduct($f, 'Special Dish', 10);
        $ing = $this->makeProduct($f, 'Flour', 10);

        $recipe = Recipe::create([
            'shop_id' => $f['shop']->id,
            'product_id' => $dish->id,
            'name' => 'Special Dish',
            'is_active' => false,
        ]);
        RecipeIngredient::create(['recipe_id' => $recipe->id, 'ingredient_product_id' => $ing->id, 'quantity' => 2]);

        $service = app(RecipeDeductionService::class);
        $this->assertFalse($service->hasRecipe($dish->id));
        $this->assertNull($service->costForProduct($dish->fresh('recipe')));

        app(DeductionRouter::class)->route(new OrderItem(['product_id' => $dish->id, 'quantity' => 2]), 'unit');

        $this->assertEqualsWithDelta(8.0, (float) $dish->stock->fresh()->quantity_on_hand, 0.001);
        $this->assertEqualsWithDelta(10.0, (float) $ing->stock->fresh()->quantity_on_hand, 0.001);
    }

    public function test_liquor_bottle_deduction_uses_bottle_capacity_and_falls_back_to_25ml_shot_size(): void
    {
        $f = $this->fixture();
        // Remove shop shot size to test 25ml fallback, and attach a 'Single' unit (rate=1)
        // to ensure bottle->capacity_ml (750ml) takes precedence over unit->conversion_rate.
        $f['shop']->shotSize()->delete();
        $whisky = Product::create([
            'shop_id' => $f['shop']->id,
            'category_id' => $f['cat']->id,
            'unit_id' => $f['unit']->id,
            'name' => 'Whisky',
            'cost_price' => 30.00,
            'selling_price' => 3.00,
        ]);
        Stock::create(['product_id' => $whisky->id, 'quantity_on_hand' => 40, 'count' => 40]);
        Bottle::create([
            'product_id' => $whisky->id,
            'is_weighable' => true,
            'capacity_ml' => 750,
            'tare_weight_g' => 400,
            'gross_weight_g' => 1150,
            'bottle_selling_price' => 50.00,
        ]);

        app(DeductionRouter::class)->route(new OrderItem(['product_id' => $whisky->id, 'quantity' => 1]), 'bottle');

        // 750ml / 25ml fallback = 30 shots deducted => 40 - 30 = 10
        $this->assertEqualsWithDelta(10.0, (float) $whisky->stock->fresh()->quantity_on_hand, 0.001);
    }

    public function test_router_ignores_tot_and_unknown_sale_types_without_touching_stock(): void
    {
        $f = $this->fixture();
        $beer = $this->makeProduct($f, 'Beer', 10);

        app(DeductionRouter::class)->route(new OrderItem(['product_id' => $beer->id, 'quantity' => 2]), 'tot');
        app(DeductionRouter::class)->route(new OrderItem(['product_id' => $beer->id, 'quantity' => 2]), 'mystery');

        $this->assertEqualsWithDelta(10.0, (float) $beer->stock->fresh()->quantity_on_hand, 0.001);
    }
}
