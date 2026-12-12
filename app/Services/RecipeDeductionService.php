<?php

namespace App\Services;

use App\Contracts\InventoryDeductionServiceInterface;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Recipe;
use Illuminate\Support\Facades\Log;

class RecipeDeductionService implements InventoryDeductionServiceInterface
{
    public function hasRecipe(string $productId): bool
    {
        return Recipe::query()
            ->where('product_id', $productId)
            ->where('is_active', true)
            ->exists();
    }

    /**
     * Deduct ingredient stock for a product sold by recipe. The caller
     * (SyncOrdersController / WasteLogController) is already inside a
     * DB::transaction, so we do not open a nested one.
     */
    public function deduct(OrderItem $item, string $saleType): void
    {
        $recipe = Recipe::with('ingredients')
            ->where('product_id', $item->product_id)
            ->where('is_active', true)
            ->first();

        if (!$recipe) {
            return;
        }

        $soldQty = (float) $item->quantity;
        if ($soldQty <= 0) {
            return;
        }

        // Deterministic lock order prevents deadlocks when two devices sell
        // cocktails that share an ingredient at the same moment.
        $ingredientIds = $recipe->ingredients
            ->pluck('ingredient_product_id')
            ->unique()
            ->sort()
            ->values()
            ->all();

        $products = Product::with('stock')
            ->whereIn('id', $ingredientIds)
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        foreach ($recipe->ingredients as $ingredient) {
            $product = $products->get($ingredient->ingredient_product_id);
            if (!$product || !$product->stock) {
                Log::warning('RecipeDeductionService: ingredient missing stock', [
                    'ingredient_product_id' => $ingredient->ingredient_product_id,
                    'recipe_id' => $recipe->id,
                ]);
                continue;
            }

            $deduction = (float) $ingredient->quantity * $soldQty;
            if ($deduction > 0) {
                $product->stock->decrement('quantity_on_hand', $deduction);
            }
        }

        Log::info('RecipeDeductionService: deducted', [
            'recipe_id' => $recipe->id,
            'product_id' => $item->product_id,
            'sold_qty' => $soldQty,
        ]);
    }

    /**
     * Recipe cost = sum of current ingredient unit costs × recipe quantities,
     * in the same "current cost" semantics as non-recipe items today.
     * Returns null if the product has no active recipe.
     */
    public function costForProduct(Product $product): ?float
    {
        $recipe = $product->recipe;
        if (!$recipe || !$recipe->is_active) {
            return null;
        }

        $recipe->loadMissing('ingredients.ingredientProduct.costDetails');

        $total = 0.0;
        foreach ($recipe->ingredients as $ingredient) {
            $ing = $ingredient->ingredientProduct;
            if (!$ing) {
                continue;
            }
            $unitCost = (float) ($ing->costDetails->unit_cost
                ?? $ing->cost_price
                ?? 0);
            $total += (float) $ingredient->quantity * $unitCost;
        }

        return $total;
    }
}
