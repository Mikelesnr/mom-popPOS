<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

class ShopOwnerSeeder extends Seeder
{
    public function run(): void
    {
        $json = File::get(database_path('data/shop_owners.json'));
        $rows = json_decode($json, true);

        foreach ($rows as $row) {
            DB::table('shop_owners')->updateOrInsert(
                ['shop_id' => $row['shop_id'], 'user_id' => $row['user_id']],
                ['created_at' => now(), 'updated_at' => now()]
            );
        }

        $this->command->info(count($rows) . ' shop_owner links seeded.');
    }
}
