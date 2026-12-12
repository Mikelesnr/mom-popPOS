<?php

namespace App\Services;

use App\Models\OrderItem;
use Illuminate\Support\Facades\Log;

class DeductionRouter
{
    public function __construct(
        protected UnitDeductionService $unitService,
        protected LiquorDeductionService $liquorService,
        protected RecipeDeductionService $recipeService,
    ) {}

    /**
     * Route one order item to the correct deduction service.
     *
     * Products without a recipe behave exactly as before. Products with a
     * recipe deduct their ingredients and skip the single-product switch.
     */
    public function route(OrderItem $item, string $saleType): void
    {
        if ($item->product_id && $this->recipeService->hasRecipe($item->product_id)) {
            $this->recipeService->deduct($item, $saleType);
            return;
        }

        switch (strtolower($saleType)) {
            case 'unit':
                $this->unitService->deduct($item, $saleType);
                break;

            case 'shot':
            case 'double':
            case 'tot':
            case 'bottle':
                $this->liquorService->deduct($item, $saleType);
                break;

            default:
                Log::warning("Unknown sale type '{$saleType}' for product ID {$item->product_id}. No stock deduction attempted.");
                break;
        }
    }
}
