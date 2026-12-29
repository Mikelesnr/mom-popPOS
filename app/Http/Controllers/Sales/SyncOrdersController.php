<?php

namespace App\Http\Controllers\Sales;

use App\Enums\InventoryItemType;
use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Product;
use App\Models\OrderItem;
use App\Models\Recipe;
use App\Models\Table;
use App\Models\Shift;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Auth;
use App\Services\DeductionRouter;
use App\Services\RecipeDeductionService;

class SyncOrdersController extends Controller
{
    /**
     * Sync orders (Sales) from the frontend PWA.
     */
    public function syncOrders(Request $request)
    {
        $request->validate(['orders' => 'required|array']);

        try {
            if (empty($request->orders)) {
                return response()->json(['message' => 'Orders synced successfully'], 200);
            }

            foreach ($request->orders as $orderData) {
                $this->validateShift((string) ($orderData['shift_id'] ?? ''));
            }

            return DB::transaction(function () use ($request) {
                foreach ($request->orders as $orderData) {
                    // 1. Update or Create the Order Header
                    // We ensure the original created_at timestamp is preserved from the POS.
                    $order = Order::updateOrCreate(
                        ['id' => $orderData['id']],
                        [
                            'shift_id' => $orderData['shift_id'] ?? null,
                            'user_id' => $orderData['user_id'] ?? null,
                            'total_amount' => $orderData['total_amount'] ?? 0,
                            'payment_method' => $orderData['payment_method'] ?? null,
                            'status' => $orderData['status'],
                            'created_at' => $orderData['created_at'],
                        ]
                    );

                    // 2. Process Items
                    if (!empty($orderData['items'])) {
                        foreach ($orderData['items'] as $itemData) {
                            // Persist item and handle stock deduction, passing the Order context
                            $this->persistOrderItem($order->id, Order::class, $itemData);
                        }
                    }
                }
                return response()->json(['message' => 'Orders synced successfully'], 200);
            });
        } catch (\Exception $e) {
            // Return 403 for shift mismatches, 500 for other errors
            $status = ($e->getMessage() === 'Shift out of sync. Please re-login.') ? 403 : 500;
            Log::error('Sync Orders Error: ' . $e->getMessage());
            return response()->json(['error' => $e->getMessage()], $status);
        }
    }

    /**
     * Sync tables (Open tabs) from the frontend PWA.
     * Structure is identical to syncOrders, but uses the Table model.
     */
    public function syncTables(Request $request)
    {
        $request->validate(['tables' => 'required|array']);

        try {
            if (empty($request->tables)) {
                return response()->json(['message' => 'Tables synced successfully'], 200);
            }

            foreach ($request->tables as $tableData) {
                $this->validateShift((string) ($tableData['shift_id'] ?? ''));
            }

            return DB::transaction(function () use ($request) {
                foreach ($request->tables as $tableData) {
                    // 1. Update or Create Table Header
                    $payment = $tableData['payment_method'] ?? null;
                    $table = Table::updateOrCreate(
                        ['id' => $tableData['id']],
                        [
                            'shift_id' => $tableData['shift_id'] ?? null,
                            'user_id' => $tableData['user_id'] ?? null,
                            'name' => $tableData['name'],
                            'total_amount' => $tableData['total_amount'] ?? 0,
                            'payment_method' => $payment['method'] ?? null,
                            'status' => $tableData['status'],
                            'created_at' => $tableData['created_at'],
                        ]
                    );

                    // 2. Process Items
                    if (!empty($tableData['items'])) {
                        foreach ($tableData['items'] as $itemData) {
                            // Persist item and handle stock deduction, passing the Table context
                            $this->persistOrderItem($table->id, Table::class, $itemData);
                        }
                    }
                }
                return response()->json(['message' => 'Tables synced successfully'], 200);
            });
        } catch (\Exception $e) {
            // Return 403 for shift mismatches, 500 for other errors
            $status = ($e->getMessage() === 'Shift out of sync. Please re-login.') ? 403 : 500;
            Log::error('Sync Orders Error: ' . $e->getMessage());
            return response()->json(['error' => $e->getMessage()], $status);
        }
    }

    /**
     * Persists a single order/table item and routes stock deduction.
     */
    protected function persistOrderItem(int|string $parentId, string $parentType, array $itemData): void
    {
        // 1. Extract Metadata Type from payload
        $rawMetadata = $itemData['metadata'] ?? [];
        $metadata = is_array($rawMetadata) ? $rawMetadata : [];
        $typeValue = $metadata['type'] ?? (is_string($rawMetadata) ? $rawMetadata : 'unit');

        // 2. Resolve product_id if a recipe ID or stale pre-reseed catalog ID was sent
        $productId = $this->resolveProductId(
            $itemData['product_id'] ?? null,
            $itemData['name'] ?? null
        );

        // 3. Prepare attributes for OrderItem
        $attributes = [
            'id' => $itemData['id'] ?? null,
            'orderable_id' => $parentId,
            'orderable_type' => $parentType,
            'product_id' => $productId,
            'name' => $itemData['name'] ?? null,
            'quantity' => $itemData['quantity'] ?? 0,
            'unit_price' => $itemData['unit_price'] ?? 0,
            'subtotal' => $itemData['subtotal'] ?? 0,
            'metadata' => $typeValue,
        ];

        try {
            $orderItem = OrderItem::updateOrCreate(['id' => $attributes['id']], $attributes);

            // Determine if we should route to deduction
            $shouldDeduct = true;

            if ($parentType === Table::class) {
                $parent = Table::find($parentId);
                // We keep this status check, but without the verbose logging
                if ($parent && $parent->status->value === 'void') {
                    $shouldDeduct = false;
                }
            }

            // Deduct stock only the first time this item reaches the server. The
            // same item can arrive again (a retry after a dropped response, a
            // deferred table uploaded again when it is closed, or the background
            // sync on another device holding a copy), and that must not take
            // the stock down a second time.
            if ($shouldDeduct && $orderItem->product_id && $orderItem->wasRecentlyCreated) {
                $this->snapshotUnitCost($orderItem);
                $this->routeDeduction($orderItem, $typeValue);
            }
        } catch (\Exception $e) {
            // Keep error logs for production visibility!
            Log::error("Failed to save/deduct item {$attributes['id']}: " . $e->getMessage());
            throw $e;
        }
    }

    /**
     * Ensure product_id points to a real products.id row. If the client sent a
     * recipe.id or a stale product_id from an older seeded catalog, resolve it
     * to the shop's current product by recipe lookup or exact product name.
     */
    private function resolveProductId(?string $productId, ?string $name): ?string
    {
        if (!$productId || Product::whereKey($productId)->exists()) {
            return $productId;
        }

        $shopId = Auth::user()?->shop_id;
        if (!$shopId) {
            return $productId;
        }

        $recipe = Recipe::where('id', $productId)
            ->where('shop_id', $shopId)
            ->first();
        if ($recipe && $recipe->product_id) {
            Log::info("Resolved recipe ID {$productId} to product ID {$recipe->product_id}.");
            return $recipe->product_id;
        }

        if ($name) {
            $byName = Product::where('shop_id', $shopId)
                ->where('name', $name)
                ->value('id');
            if ($byName) {
                Log::warning("Resolved stale product ID {$productId} ('{$name}') to {$byName}.");
                return $byName;
            }
        }

        return $productId;
    }

    private function snapshotUnitCost(OrderItem $item): void
    {
        $product = Product::with(['costDetails', 'recipe.ingredients.ingredientProduct.costDetails'])
            ->find($item->product_id);

        if (!$product) {
            return;
        }

        $recipeService = app(RecipeDeductionService::class);
        $recipeCost = $recipeService->costForProduct($product);

        // Recipe products: cost = recipe sum. Non-recipe: full bottle sales
        // snapshot bottle cost_price, while units/shots snapshot unit_cost.
        if ($recipeCost !== null) {
            $unitCost = $recipeCost;
        } elseif ($item->metadata === InventoryItemType::BOTTLE) {
            $unitCost = (float) ($product->cost_price ?? $product->costDetails->unit_cost ?? 0);
        } else {
            $unitCost = (float) ($product->costDetails->unit_cost ?? $product->cost_price ?? 0);
        }

        $item->update(['unit_cost_at_sale' => $unitCost]);
    }

    /**
     * Determines which service to use based on sale type and invokes deduction.
     * Laravel's Service Container resolves the required singleton services.
     */
    private function routeDeduction(OrderItem $item, string $saleType): void
    {
        app(DeductionRouter::class)->route($item, $saleType);
    }


    private function validateShift(string $requestShiftId)
    {
        $shopId = Auth::user()->shop_id;

        $activeShift = Shift::where('shop_id', $shopId)
            ->whereNull('closed_at')
            ->first();

        // LOGGING: See exactly what the server is comparing
        Log::info('Shift Validation Check:', [
            'request_shift_id' => $requestShiftId,
            'active_shift_id' => $activeShift ? $activeShift->id : 'NULL',
            'shop_id' => $shopId
        ]);

        if (!$activeShift || $activeShift->id !== $requestShiftId) {
            Log::warning('Shift Validation FAILED:', [
                'reason' => !$activeShift ? 'No active shift found' : 'ID mismatch'
            ]);
            throw new \Exception('Shift out of sync. Please re-login.');
        }
    }
}
