<?php

namespace App\Http\Controllers\Stock;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Recipe;
use App\Models\RecipeIngredient;
use App\Models\Unit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class RecipeController extends Controller
{
    public function index(Request $request)
    {
        $shopId = $request->user()->shop_id;

        return Recipe::with([
            'ingredients.ingredientProduct:id,name,unit_id',
            'product:id,name,category_id,selling_price,is_sellable',
            'product.category:id,name,slug,is_bar,is_kitchen',
        ])
            ->where('shop_id', $shopId)
            ->orderBy('created_at', 'desc')
            ->get();
    }

    public function show(Recipe $recipe)
    {
        Gate::authorize('update', $recipe);
        $recipe->load([
            'ingredients.ingredientProduct',
            'product:id,name,category_id,selling_price,is_sellable',
            'product.category:id,name,slug,is_bar,is_kitchen',
        ]);

        return $recipe;
    }

    /**
     * Create a recipe. The sellable product is generated server-side; the
     * caller only supplies category, name, price, and ingredients. This
     * matches how the POS actually thinks about a recipe: it's a menu item
     * assembled from stock items, not a stock item itself.
     */
    public function store(Request $request)
    {
        $shopId = $request->user()->shop_id;

        $validated = $request->validate([
            'category_id' => ['required', 'uuid', 'exists:categories,id'],
            'name' => ['required', 'string', 'max:255'],
            'selling_price' => ['required', 'numeric', 'min:0'],
            'is_bar' => ['sometimes', 'boolean'],
            'is_kitchen' => ['sometimes', 'boolean'],
            'ingredients' => ['required', 'array', 'min:1'],
            'ingredients.*.ingredient_product_id' => ['required', 'uuid', 'exists:products,id'],
            'ingredients.*.quantity' => ['required', 'numeric', 'min:0.001'],
        ]);

        $category = Category::where('id', $validated['category_id'])
            ->where('shop_id', $shopId)
            ->firstOrFail();

        // No two recipes on the same shop can share a name — the POS menu
        // would be ambiguous and the name appears on kitchen tickets.
        $duplicate = Product::where('shop_id', $shopId)
            ->where('name', $validated['name'])
            ->whereHas('recipe')
            ->exists();
        if ($duplicate) {
            return response()->json(
                ['message' => 'A recipe with that name already exists.'],
                422
            );
        }

        // Every ingredient must belong to the same shop.
        $foreign = Product::whereIn(
            'id',
            collect($validated['ingredients'])->pluck('ingredient_product_id')
        )->where('shop_id', '!=', $shopId)->exists();
        abort_if($foreign, 422, 'All ingredients must belong to this shop.');

        return DB::transaction(function () use ($validated, $shopId, $category) {
            $isBar = $validated['is_bar'] ?? (bool) $category->is_bar;
            $isKitchen = $validated['is_kitchen'] ?? (bool) $category->is_kitchen;

            $singleUnit = Unit::where('name', 'Single')->firstOrFail();

            // The pseudo product: sellable, but its stock lives on its
            // ingredients. cost_price and unit_cost are 0 because the real
            // cost is the ingredient sum, snapshotted onto the order item at
            // sale time.
            $product = Product::create([
                'shop_id' => $shopId,
                'category_id' => $category->id,
                'unit_id' => $singleUnit->id,
                'name' => $validated['name'],
                'cost_price' => 0,
                'selling_price' => $validated['selling_price'],
                'is_perishable' => false,
                'is_sellable' => true,
            ]);

            $product->stock()->create(['quantity_on_hand' => 0, 'count' => 0]);
            $product->costDetails()->create(['unit_cost' => 0]);

            $recipe = Recipe::create([
                'shop_id' => $shopId,
                'product_id' => $product->id,
                'name' => $validated['name'],
                'is_active' => true,
                'is_bar' => $isBar,
                'is_kitchen' => $isKitchen,
            ]);

            $this->replaceIngredients($recipe, $validated['ingredients']);

            return response()->json(
                $recipe->load(['ingredients', 'product.category']),
                201
            );
        });
    }

    public function update(Request $request, Recipe $recipe)
    {
        Gate::authorize('update', $recipe);
        $shopId = $recipe->shop_id;

        $validated = $request->validate([
            'category_id' => ['sometimes', 'uuid', 'exists:categories,id'],
            'name' => ['sometimes', 'string', 'max:255'],
            'selling_price' => ['sometimes', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
            'is_bar' => ['sometimes', 'boolean'],
            'is_kitchen' => ['sometimes', 'boolean'],
            'ingredients' => ['sometimes', 'array'],
            'ingredients.*.ingredient_product_id' => ['required_with:ingredients', 'uuid', 'exists:products,id'],
            'ingredients.*.quantity' => ['required_with:ingredients', 'numeric', 'min:0.001'],
        ]);

        if (isset($validated['ingredients'])) {
            $foreign = Product::whereIn(
                'id',
                collect($validated['ingredients'])->pluck('ingredient_product_id')
            )->where('shop_id', '!=', $shopId)->exists();
            abort_if($foreign, 422, 'All ingredients must belong to this shop.');
        }

        if (isset($validated['category_id'])) {
            $ok = Category::where('id', $validated['category_id'])
                ->where('shop_id', $shopId)->exists();
            abort_unless($ok, 422, 'Category does not belong to this shop.');
        }

        return DB::transaction(function () use ($validated, $recipe) {
            $recipe->update(
                collect($validated)
                    ->only(['name', 'is_active', 'is_bar', 'is_kitchen'])
                    ->toArray()
            );

            // Mirror name / price / category / active flag onto the product,
            // so the POS menu reflects the recipe exactly.
            $productData = [];
            if (isset($validated['name'])) $productData['name'] = $validated['name'];
            if (isset($validated['selling_price'])) $productData['selling_price'] = $validated['selling_price'];
            if (isset($validated['category_id'])) $productData['category_id'] = $validated['category_id'];
            if (isset($validated['is_active'])) $productData['is_sellable'] = (bool) $validated['is_active'];
            if (!empty($productData)) $recipe->product->update($productData);

            if (isset($validated['ingredients'])) {
                $this->replaceIngredients($recipe, $validated['ingredients']);
            }

            return $recipe->fresh([
                'ingredients',
                'product.category',
            ]);
        });
    }

    public function destroy(Recipe $recipe)
    {
        Gate::authorize('delete', $recipe);

        // A recipe that has ever been sold must not be hard-deleted:
        // order_items.product_id references the pseudo product, and those
        // rows are the only record of the cocktail on cashups and history.
        // Deactivating hides it from the POS while keeping history intact.
        $hasSales = OrderItem::where('product_id', $recipe->product_id)->exists();
        if ($hasSales) {
            return response()->json([
                'message' => 'This recipe has been sold before. Deactivate it instead of deleting, so past cashups keep their record.',
            ], 409);
        }

        return DB::transaction(function () use ($recipe) {
            $product = $recipe->product;
            $recipe->ingredients()->delete();
            $recipe->delete();

            if ($product) {
                $product->stock()->delete();
                $product->costDetails()->delete();
                $product->delete();
            }

            return response()->noContent();
        });
    }

    private function replaceIngredients(Recipe $recipe, array $ingredients): void
    {
        RecipeIngredient::where('recipe_id', $recipe->id)->delete();
        foreach ($ingredients as $ing) {
            RecipeIngredient::create([
                'recipe_id' => $recipe->id,
                'ingredient_product_id' => $ing['ingredient_product_id'],
                'quantity' => $ing['quantity'],
            ]);
        }
    }
}
