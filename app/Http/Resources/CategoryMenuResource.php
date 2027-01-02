<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CategoryMenuResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'is_kitchen' => (bool) $this->is_kitchen,
            'is_bar' => (bool) $this->is_bar,
            'products' => $this->products->map(fn($p) => [
                'id' => $p->id,
                'category_id' => $p->category_id,
                'unit_id' => $p->unit_id,
                'name' => $p->name,
                'barcode' => $p->barcode,
                'cost_price' => (float) $p->cost_price,
                'selling_price' => (float) $p->selling_price,
                'is_perishable' => (bool) $p->is_perishable,
                'is_sellable' => (bool) $p->is_sellable,
                'is_bottle' => $p->bottle !== null,
                'bottle_specs' => $p->bottle ? [
                    'is_weighable' => (bool) $p->bottle->is_weighable,
                    'capacity_ml' => (int) $p->bottle->capacity_ml,
                    'tare_weight_g' => (int) $p->bottle->tare_weight_g,
                    'gross_weight_g' => (int) $p->bottle->gross_weight_g,
                    'bottle_selling_price' => $p->bottle->bottle_selling_price,
                ] : null,
                'unit' => $p->unit ? [
                    'id' => $p->unit->id,
                    'name' => $p->unit->name,
                    'conversion_rate' => (float) $p->unit->conversion_rate,
                ] : null,
                'stock' => $p->stock ? [
                    'quantity_on_hand' => (float) $p->stock->quantity_on_hand,
                ] : null,
                // NEW: recipe rides inside the existing catalogs blob.
                // No Dexie version bump needed.
                'recipe' => $p->recipe ? [
                    'id' => $p->recipe->id,
                    'is_active' => (bool) $p->recipe->is_active,
                    'is_bar' => (bool) $p->recipe->is_bar,
                    'is_kitchen' => (bool) $p->recipe->is_kitchen,
                    'ingredients' => $p->recipe->ingredients->map(fn($i) => [
                        'ingredient_product_id' => $i->ingredient_product_id,
                        'quantity' => (float) $i->quantity,
                    ])->values(),
                ] : null,
            ]),
        ];
    }
}
