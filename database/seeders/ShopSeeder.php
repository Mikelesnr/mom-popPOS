<?php

namespace Database\Seeders;

use App\Models\Shop;
use App\Models\Category;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class ShopSeeder extends Seeder
{
    /**
     * Which categories default to bar, and which to kitchen.
     * Anything not listed is neither (normal-shop categories).
     */
    private const BAR_CATEGORIES = [
        'Spirits',
        'Beers',
        'Ciders',
        'Soft Drinks',
        'Cocktails',
        'Liquors',
        'Wines',
        'Whiskey',
        'Brandy',
        'Shots',
    ];

    private const KITCHEN_CATEGORIES = [
        'Mains',
        'Steaks',
        'Desserts',
        'Groceries',
        'Bakery',
        'Confectionery',
    ];

    public function run(): void
    {
        $json = File::get(database_path('data/shops.json'));
        $shops = json_decode($json, true);

        foreach ($shops as $shopData) {
            $shop = Shop::updateOrCreate(['id' => $shopData['id']], $shopData);

            // Populate layout configurations relative to specific business operations.
            if ($shop->shop_type === 'restobar') {
                $categories = ['Liquors', 'Wines', 'Whiskey', 'Brandy', 'Shots', 'Steaks', 'Mains', 'Desserts', 'Cocktails'];
            } else {
                $categories = ['Groceries', 'Beverages', 'Bakery', 'Toiletries', 'Confectionery'];
            }

            foreach ($categories as $catName) {
                Category::updateOrCreate(
                    [
                        'shop_id' => $shop->id,
                        'name' => $catName,
                    ],
                    [
                        'slug' => Str::slug($catName),
                        'is_bar' => in_array($catName, self::BAR_CATEGORIES, true),
                        'is_kitchen' => in_array($catName, self::KITCHEN_CATEGORIES, true),
                    ]
                );
            }
        }
    }
}
