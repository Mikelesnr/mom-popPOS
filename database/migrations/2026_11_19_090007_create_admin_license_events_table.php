<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('admin_license_events')) {
            return;
        }

        Schema::create('admin_license_events', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('shop_id')
                ->constrained('shops')
                ->cascadeOnDelete();
            $table->foreignUuid('admin_user_id')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();
            $table->string('action', 32);            // activate | deactivate | extend | update
            $table->integer('days')->nullable();     // only for activate / extend
            $table->string('previous_status', 32)->nullable();
            $table->string('new_status', 32)->nullable();
            $table->date('previous_expires_at')->nullable();
            $table->date('new_expires_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->index(['shop_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('admin_license_events');
    }
};
