<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Database\Seeders\UserSeeder;
use Database\Seeders\ShopSeeder;
use Database\Seeders\PaymentMethodSeeder;
use Database\Seeders\InventorySeeder;
use Database\Seeders\RecipeSeeder;
use Database\Seeders\ShopOwnerSeeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // User::factory(10)->create();


        $this->call([
            ShopSeeder::class,
            UserSeeder::class,
            ShopOwnerSeeder::class,
            InventorySeeder::class,
            RecipeSeeder::class,
            PaymentMethodSeeder::class,
        ]);
    }
}
