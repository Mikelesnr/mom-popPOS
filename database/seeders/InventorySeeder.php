<?php

namespace Database\Seeders;

use App\Models\Shop;
use App\Models\Category;
use App\Models\Product;
use App\Models\Bottle;
use App\Models\ShotSize;
use App\Models\Unit;
use App\Models\Stock;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class InventorySeeder extends Seeder
{
    public function run(): void
    {
        $shop = Shop::where('shop_type', 'restobar')->first() ?? Shop::first();

        if (!$shop) {
            $this->command->info('No shop found. Seeding stopped.');
            return;
        }

        $this->command->info("Seeding inventory for shop: {$shop->name}");

        // Categories — categories.json is the intended source of truth, but
        // ShopSeeder may have already created some of these with random UUIDs.
        // Resolve by (shop_id, slug) first so we reuse the existing row instead
        // of colliding on the categories_shop_id_slug_unique index.
        $categoriesJson = File::get(database_path('data/categories.json'));
        $categoryRows = json_decode($categoriesJson, true);

        foreach ($categoryRows as $cat) {
            Category::updateOrCreate(
                ['shop_id' => $shop->id, 'slug' => Str::slug($cat['slug'])],
                [
                    'id' => $cat['id'],
                    'name' => $cat['name'],
                ]
            );
        }

        // Station classification (category is the source of truth for the
        // audit COGS split).
        $stationMap = [
            'spirits'     => ['is_bar' => true],
            'beers'       => ['is_bar' => true],
            'ciders'      => ['is_bar' => true],
            'soft-drinks' => ['is_bar' => true],
            'cocktails'   => ['is_bar' => true],
            'liquors'     => ['is_bar' => true],
            'wines'       => ['is_bar' => true],
            'whiskey'     => ['is_bar' => true],
            'brandy'      => ['is_bar' => true],
            'shots'       => ['is_bar' => true],
            'mains'       => ['is_kitchen' => true],
            'steaks'      => ['is_kitchen' => true],
            'desserts'    => ['is_kitchen' => true],
            'groceries'   => ['is_kitchen' => true],
            'bakery'      => ['is_kitchen' => true],
            'confectionery' => ['is_kitchen' => true],
        ];
        foreach ($stationMap as $slug => $flags) {
            Category::where('shop_id', $shop->id)
                ->where('slug', $slug)
                ->update($flags);
        }

        // Units — same trap here: ShopSeeder does not create units, so this
        // one is unaffected today, but key on slug-style identity anyway so
        // a re-run after someone edits units.json doesn't duplicate.
        $unitsJson = File::get(database_path('data/units.json'));
        $units = json_decode($unitsJson, true);
        foreach ($units as $unitData) {
            Unit::updateOrCreate(
                ['id' => $unitData['id']],
                [
                    'name' => $unitData['name'],
                    'conversion_rate' => $unitData['conversion_rate'],
                    'type' => $unitData['type'],
                ]
            );
        }

        // Products
        $productsJson = File::get(database_path('data/products.json'));
        $products = json_decode($productsJson, true);

        $count = 0;
        foreach ($products as $productData) {
            $product = Product::updateOrCreate(
                ['id' => $productData['id']],
                [
                    'shop_id' => $shop->id,
                    'category_id' => $productData['category_id'],
                    'unit_id' => $productData['unit_id'],
                    'name' => $productData['name'],
                    'cost_price' => $productData['cost_price'],
                    'selling_price' => $productData['selling_price'],
                    'is_perishable' => $productData['is_perishable'] ?? false,
                    'is_sellable' => $productData['is_sellable'] ?? true,
                ]
            );

            $conversionRate = $productData['conversion'] ?? 1;
            $unitCost = $productData['cost_price'] / $conversionRate;

            $product->costDetails()->updateOrCreate(
                ['product_id' => $product->id],
                ['unit_cost' => $unitCost]
            );

            if (isset($productData['bottle_specs'])) {
                Bottle::updateOrCreate(['product_id' => $product->id], [
                    'is_weighable' => $productData['bottle_specs']['is_weighable'],
                    'capacity_ml' => $productData['bottle_specs']['capacity_ml'],
                    'tare_weight_g' => $productData['bottle_specs']['tare_weight_g'],
                    'gross_weight_g' => $productData['bottle_specs']['gross_weight_g'],
                    'bottle_selling_price' => $productData['bottle_specs']['bottle_selling_price'] ?? null,
                ]);
            }

            Stock::firstOrCreate(
                ['product_id' => $product->id],
                [
                    'quantity_on_hand' => $productData['initial_stock'] ?? 0.000,
                    'count' => 0.000,
                ]
            );

            $count++;
        }
        $this->command->info("{$count} products and their stock levels seeded.");

        ShotSize::firstOrCreate(
            ['shop_id' => $shop->id, 'size_ml' => 25],
            ['size_ml' => 25]
        );
    }
}
