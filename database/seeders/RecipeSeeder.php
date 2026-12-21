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
        $shop = Shop::where('shop_type', 'restobar')->first() ?? Shop::first();
        if (!$shop) {
            $this->command->info('No shop found. Recipe seeding stopped.');
            return;
        }

        $this->command->info("Seeding recipes for shop: {$shop->name}");

        $categoryBySlug = Category::where('shop_id', $shop->id)
            ->get()
            ->keyBy('slug');

        $this->assertCategory($categoryBySlug, 'cocktails');
        $this->assertCategory($categoryBySlug, 'mains');

        $recipeDefs = json_decode(
            File::get(database_path('data/recipes.json')),
            true
        );

        if (!is_array($recipeDefs) || empty($recipeDefs)) {
            $this->command->warn('No recipes found in database/data/recipes.json.');
            return;
        }

        $ingredientNames = collect($recipeDefs)
            ->flatMap(fn($d) => collect($d['ingredients'] ?? [])->pluck('product_name'))
            ->filter()
            ->unique()
            ->values();

        $productsByName = Product::where('shop_id', $shop->id)
            ->whereIn('name', $ingredientNames)
            ->get()
            ->keyBy('name');

        $missingGlobal = $ingredientNames->diff($productsByName->keys());
        if ($missingGlobal->isNotEmpty()) {
            $this->command->warn(
                'Missing ingredient products (recipes using them will be skipped): '
                    . $missingGlobal->implode(', ')
            );
        }

        $singleUnit = Unit::where('name', 'Single')->firstOrFail();

        $seeded = 0;
        $skipped = 0;

        foreach ($recipeDefs as $def) {
            $name = $def['product_name'];
            $slug = $def['category_slug'] ?? '';

            if (!isset($categoryBySlug[$slug])) {
                $this->command->error("Skipping '{$name}': missing category slug '{$slug}'.");
                $skipped++;
                continue;
            }

            $ingredients = collect($def['ingredients'] ?? []);
            $missingForRecipe = $ingredients
                ->pluck('product_name')
                ->diff($productsByName->keys());

            if ($missingForRecipe->isNotEmpty()) {
                $this->command->error(
                    "Skipping '{$name}': missing ingredient(s): " . $missingForRecipe->implode(', ')
                );
                $skipped++;
                continue;
            }

            $isActive = array_key_exists('is_active', $def) ? (bool) $def['is_active'] : true;

            $sellable = Product::updateOrCreate(
                ['shop_id' => $shop->id, 'name' => $name],
                [
                    'category_id' => $categoryBySlug[$slug]->id,
                    'unit_id' => $singleUnit->id,
                    'cost_price' => $def['cost_price'] ?? 0,
                    'selling_price' => $def['selling_price'],
                    'is_perishable' => false,
                    'is_sellable' => $isActive,
                ]
            );

            Stock::firstOrCreate(
                ['product_id' => $sellable->id],
                ['quantity_on_hand' => 0, 'count' => 0]
            );

            $resolved = $ingredients->map(fn($ing) => [
                'product_id' => $productsByName[$ing['product_name']]->id,
                'quantity' => $ing['quantity'],
            ])->all();

            DB::transaction(function () use ($sellable, $def, $resolved, $shop, $isActive) {
                $recipe = Recipe::updateOrCreate(
                    ['product_id' => $sellable->id],
                    [
                        'shop_id' => $shop->id,
                        'name' => $def['product_name'],
                        'is_active' => $isActive,
                        'is_bar' => (bool) ($def['is_bar'] ?? false),
                        'is_kitchen' => (bool) ($def['is_kitchen'] ?? false),
                    ]
                );

                RecipeIngredient::where('recipe_id', $recipe->id)->delete();
                foreach ($resolved as $row) {
                    RecipeIngredient::create([
                        'recipe_id' => $recipe->id,
                        'ingredient_product_id' => $row['product_id'],
                        'quantity' => $row['quantity'],
                    ]);
                }
            });

            $seeded++;
        }

        $this->command->info("Recipe seeding finished. Seeded: {$seeded}, Skipped: {$skipped}.");
    }

    private function assertCategory($bySlug, string $slug): void
    {
        if (!isset($bySlug[$slug])) {
            $this->command->error("Category '{$slug}' not found. Check categories.json and re-run ShopSeeder.");
            throw new \RuntimeException("Missing category: {$slug}");
        }
    }
}
