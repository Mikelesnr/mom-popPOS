<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            // A string keeps leading zeros. Several products may have none.
            $table->string('barcode', 64)->nullable();
            $table->unique(['shop_id', 'barcode']);
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropUnique(['shop_id', 'barcode']);
            $table->dropColumn('barcode');
        });
    }
};
