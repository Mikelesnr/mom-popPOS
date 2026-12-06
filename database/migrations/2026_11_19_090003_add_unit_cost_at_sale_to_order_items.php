<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            // Nullable on purpose. Existing rows stay null and fall back to
            // today's report-time cost calculation. New sales snapshot.
            $table->decimal('unit_cost_at_sale', 10, 3)->nullable()->after('subtotal');
        });
    }

    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->dropColumn('unit_cost_at_sale');
        });
    }
};
