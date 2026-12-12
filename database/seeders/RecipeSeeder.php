<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Product;
use App\Models\Recipe;
use App\Models\RecipeIngredient;
use App\Models\Shop;
use App\Models\Stock;
use App\Models\Unit;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class RecipeSeeder extends Seeder
{
    public function run(): void
    {
        $shop = Shop::where('shop_type', 'restobar')->first();
        if (!$shop) {
            $this->command->info('No restobar shop found. Recipe seeding stopped.');
            return;
        }

        $this->command->info("Seeding recipes for shop: {$shop->name}");

        // 1. Look up the categories by slug from categories.json.
        //    These are guaranteed to exist because ShopSeeder / InventorySeeder
        //    have already run.
        $categoryBySlug = Category::where('shop_id', $shop->id)
            ->get()
            ->keyBy('slug');

        $this->assertCategory($categoryBySlug, 'spirits');
        $this->assertCategory($categoryBySlug, 'mains');

        // 2. Load recipes.json (sellable cocktails/dishes + their ingredients).
        $recipeDefs = json_decode(
            File::get(database_path('data/recipes.json')),
            true
        );

        // 3. Resolve every product name that appears in recipes.json, once.
        //    Includes existing catalog (spirits, mixers) and the food
        //    ingredient products added to products.json.
        $ingredientNames = collect($recipeDefs)
            ->flatMap(fn($d) => collect($d['ingredients'])->pluck('product_name'))
            ->unique()
            ->values();

        $productsByName = Product::where('shop_id', $shop->id)
            ->whereIn('name', $ingredientNames)
            ->get()
            ->keyBy('name');

        $missing = $ingredientNames->diff($productsByName->keys());
        if ($missing->isNotEmpty()) {
            $this->command->error('Missing ingredient products: ' . $missing->implode(', '));
            return;
        }

        // 4. Determine the unit for sellable recipe products.
        //    Recipe products are not stock-tracked in the usual sense
        //    (stock lives on their ingredients), so we attach the simple
        //    "Single" unit to satisfy the FK. is_sellable = true so they
        //    appear on the POS menu.
        $singleUnit = Unit::where('name', 'Single')->firstOrFail();

        // 5. Create each recipe.
        foreach ($recipeDefs as $def) {
            $sellable = Product::updateOrCreate(
                ['shop_id' => $shop->id, 'name' => $def['product_name']],
                [
                    'category_id' => $categoryBySlug[$def['category_slug']]->id,
                    'unit_id' => $singleUnit->id,
                    'cost_price' => $def['cost_price'] ?? 0,
                    'selling_price' => $def['selling_price'],
                    'is_perishable' => false,
                    'is_sellable' => true,
                ]
            );

            // Recipe products still need a stock row (the model always
            // creates one on product creation). It will never be decremented
            // because RecipeDeductionService routes deduction to ingredients.
            Stock::firstOrCreate(
                ['product_id' => $sellable->id],
                ['quantity_on_hand' => 0, 'count' => 0]
            );

            $resolved = collect($def['ingredients'])->map(fn($ing) => [
                'product_id' => $productsByName[$ing['product_name']]->id,
                'quantity' => $ing['quantity'],
            ])->all();

            DB::transaction(function () use ($sellable, $def, $resolved, $shop) {
                $recipe = Recipe::updateOrCreate(
                    ['product_id' => $sellable->id],
                    [
                        'shop_id' => $shop->id,
                        'name' => $def['product_name'],
                        'is_active' => true,
                        'is_bar' => $def['is_bar'],
                        'is_kitchen' => $def['is_kitchen'],
                    ]
                );

                // Replace ingredients so re-running the seeder is idempotent.
                RecipeIngredient::where('recipe_id', $recipe->id)->delete();
                foreach ($resolved as $row) {
                    RecipeIngredient::create([
                        'recipe_id' => $recipe->id,
                        'ingredient_product_id' => $row['product_id'],
                        'quantity' => $row['quantity'],
                    ]);
                }
            });

            $this->command->info("Seeded recipe: {$def['product_name']}");
        }
    }

    private function assertCategory($bySlug, string $slug): void
    {
        if (!isset($bySlug[$slug])) {
            $this->command->error("Category '{$slug}' not found. Check categories.json and re-run ShopSeeder.");
            throw new \RuntimeException("Missing category: {$slug}");
        }
    }
}
