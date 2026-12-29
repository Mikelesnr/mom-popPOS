<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Every device that has paired with a shop, registered on the server so
        // management can see it and remove it. A removed device is blacklisted:
        // it is refused on every later request, even after its local data is wiped.
        Schema::create('shop_devices', function (Blueprint $table) {
            $table->uuid('device_id')->primary();
            $table->foreignUuid('shop_id')->constrained('shops')->cascadeOnDelete();
            $table->string('name', 40)->nullable();
            $table->string('user_name')->nullable();
            $table->boolean('can_print')->default(false);
            $table->boolean('is_kitchen')->default(false);
            $table->boolean('is_bar')->default(false);
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamp('last_sync_at')->nullable();
            $table->timestamp('blacklisted_at')->nullable();
            $table->foreignUuid('blacklisted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['shop_id', 'blacklisted_at']);
        });

        // Optional VAT or sales tax rate for the shop. Null means no tax is shown on slips.
        Schema::table('shops', function (Blueprint $table) {
            $table->decimal('tax_rate', 5, 2)->nullable()->after('auto_print_receipts');
        });
    }

    public function down(): void
    {
        Schema::table('shops', function (Blueprint $table) {
            $table->dropColumn('tax_rate');
        });
        Schema::dropIfExists('shop_devices');
    }
};
