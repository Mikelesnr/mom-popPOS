<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('recipe_ingredients', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('recipe_id')->constrained('recipes')->cascadeOnDelete();
            // restrictOnDelete: deleting a product that is used in a recipe
            // must fail loudly rather than silently corrupt the recipe.
            $table->foreignUuid('ingredient_product_id')
                ->constrained('products')
                ->restrictOnDelete();
            // Quantity in the ingredient's BASE UNIT:
            //   unit product   -> 1 = one item
            //   bottle product -> 1 = one shot (at the shop's shot size)
            // Matches stocks.quantity_on_hand precision.
            $table->decimal('quantity', 10, 3);
            $table->timestamps();
            $table->unique(['recipe_id', 'ingredient_product_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('recipe_ingredients');
    }
};
