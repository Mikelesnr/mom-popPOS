<?php

namespace App\Http\Controllers\Audit;

use App\Http\Controllers\Controller;
use App\Models\Shift;
use App\Models\StockVariance;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class AuditController extends Controller
{
    public function getAuditData(Request $request)
    {
        try {
            $validated = $request->validate([
                'shopId' => 'required',
                'startDate' => 'required|date',
                'endDate' => 'required|date',
            ]);

            $start = $validated['startDate'] . ' 00:00:00';
            $end = $validated['endDate'] . ' 23:59:59';

            $shifts = Shift::where('shop_id', $validated['shopId'])
                ->whereBetween('created_at', [$start, $end])
                ->whereNotNull('closed_at')
                ->with([
                    'staff',
                    'orders.items.product.category',
                    'orders.items.product.costDetails',
                    'orders.items.product.recipe.ingredients.ingredientProduct.costDetails',
                    'tables.items.product.category',
                    'tables.items.product.costDetails',
                    'tables.items.product.recipe.ingredients.ingredientProduct.costDetails',
                    'wasteLogs.product.category',
                    'wasteLogs.product.costDetails',
                    'wasteLogs.product.recipe.ingredients.ingredientProduct.costDetails',
                ])
                ->get();

            $variances = StockVariance::whereBetween('created_at', [$start, $end])
                ->whereHas('product', fn($q) => $q->where('shop_id', $validated['shopId']))
                ->with('product.costDetails')
                ->get();

            $shiftMap = $this->processShifts($shifts);
            $this->processVariances($variances, $shiftMap);

            return response()->json($this->formatAuditData($shiftMap));
        } catch (\Throwable $e) {
            Log::error('Audit Controller Error: ' . $e->getMessage());
            return response()->json([
                'error' => 'Data aggregation failed',
                'details' => $e->getMessage(),
            ], 500);
        }
    }

    private function processShifts($shifts): array
    {
        $shiftMap = [];

        foreach ($shifts as $shift) {
            $orderSales = $shift->orders->where('status', 'paid')->sum(fn($o) => (float) $o->total_amount);
            $tableSales = $shift->tables->where('status', 'closed')->sum(fn($t) => (float) $t->total_amount);

            $shiftItems = $shift->orders->pluck('items')->flatten()
                ->concat($shift->tables->pluck('items')->flatten());

            $itemCostBar = $shiftItems
                ->filter(fn($i) => $this->stationOf($i) === 'bar')
                ->sum(fn($i) => $this->calculateItemCost($i));
            $itemCostKitchen = $shiftItems
                ->filter(fn($i) => $this->stationOf($i) === 'kitchen')
                ->sum(fn($i) => $this->calculateItemCost($i));

            $wasteCostBar = $shift->wasteLogs
                ->filter(fn($w) => $this->stationOf($w) === 'bar')
                ->sum(fn($w) => $this->calculateItemCost($w));
            $wasteCostKitchen = $shift->wasteLogs
                ->filter(fn($w) => $this->stationOf($w) === 'kitchen')
                ->sum(fn($w) => $this->calculateItemCost($w));

            $shiftMap[$shift->id] = [
                'shift_id' => $shift->id,
                'date' => $shift->created_at->format('Y-m-d'),
                'opened_at' => optional($shift->opened_at)->toDateTimeString(),
                'closed_at' => optional($shift->closed_at)->toDateTimeString(),
                'sales' => $orderSales + $tableSales,

                'itemCost' => $shiftItems->sum(fn($i) => $this->calculateItemCost($i)),
                'wasteCost' => $shift->wasteLogs->sum(fn($w) => $this->calculateItemCost($w)),

                'itemCostBar' => $itemCostBar,
                'itemCostKitchen' => $itemCostKitchen,
                'wasteCostBar' => $wasteCostBar,
                'wasteCostKitchen' => $wasteCostKitchen,

                'variance_items' => [],
                'staff_names' => array_values(array_unique($shift->staff->pluck('name')->toArray())),
            ];
        }

        return $shiftMap;
    }

    private function processVariances($variances, array &$shiftMap): void
    {
        $sortedShifts = $shiftMap;
        uasort($sortedShifts, fn($a, $b) => strtotime($a['closed_at']) <=> strtotime($b['closed_at']));
        $shiftIds = array_keys($sortedShifts);

        foreach ($variances as $v) {
            if (!$v->product) continue;

            $shiftId = $this->matchShiftForVariance($v, $shiftMap, $shiftIds);
            if ($shiftId === null) {
                Log::warning("Variance unmatched: ID {$v->id} at {$v->created_at}");
                continue;
            }

            $pid = $v->product_id;
            $unitCost = $v->product->costDetails->unit_cost ?? ($v->product->cost_price ?? 0);

            if (!isset($shiftMap[$shiftId]['variance_items'][$pid])) {
                $shiftMap[$shiftId]['variance_items'][$pid] = [
                    'product_id' => $pid,
                    'product_name' => $v->product->name,
                    'quantity' => 0,
                    'unit_cost' => (float) $unitCost,
                ];
            }
            $shiftMap[$shiftId]['variance_items'][$pid]['quantity'] += (float) $v->variance;
        }
    }

    private function matchShiftForVariance($variance, array $shiftMap, array $shiftIds): ?string
    {
        if (!$variance->created_at) return null;
        $vTs = $variance->created_at->timestamp;

        foreach ($shiftIds as $index => $shiftId) {
            $shift = $shiftMap[$shiftId];
            $opened = strtotime($shift['opened_at']);
            $closed = strtotime($shift['closed_at']);

            if ($vTs >= $opened && $vTs <= $closed) return $shiftId;

            if ($vTs > $closed) {
                $nextShiftId = $shiftIds[$index + 1] ?? null;
                if (!$nextShiftId) return $shiftId;

                $nextShiftClosed = strtotime($shiftMap[$nextShiftId]['closed_at']);
                if ($vTs <= $nextShiftClosed) return $shiftId;
            }
        }
        return null;
    }

    private function formatAuditData(array $shiftMap): array
    {
        $rows = array_map(function ($d) {
            $itemCost        = (float) ($d['itemCost'] ?? 0);
            $wasteCost       = (float) ($d['wasteCost'] ?? 0);
            $itemCostBar     = (float) ($d['itemCostBar'] ?? 0);
            $itemCostKitchen = (float) ($d['itemCostKitchen'] ?? 0);
            $wasteCostBar    = (float) ($d['wasteCostBar'] ?? 0);
            $wasteCostKitchen = (float) ($d['wasteCostKitchen'] ?? 0);

            $itemCostNeither  = $itemCost - $itemCostBar - $itemCostKitchen;
            $wasteCostNeither = $wasteCost - $wasteCostBar - $wasteCostKitchen;

            $totalCostsBefore = $itemCost + $wasteCost;

            $varianceItems = array_values($d['variance_items']);
            foreach ($varianceItems as &$item) {
                $item['cost_impact'] = $item['quantity'] * $item['unit_cost'] * -1;
            }
            unset($item);

            $totalVariance   = array_sum(array_column($varianceItems, 'cost_impact'));
            $totalCostsAfter = $totalCostsBefore + $totalVariance;

            usort($varianceItems, fn($a, $b) => abs($b['cost_impact']) <=> abs($a['cost_impact']));

            $sales = (float) ($d['sales'] ?? 0);

            return [
                'shift_id' => $d['shift_id'],
                'date' => $d['date'],
                'opened_at' => $d['opened_at'],
                'closed_at' => $d['closed_at'],
                'sales' => $d['sales'],

                'itemCost' => $itemCost,
                'wasteCost' => $wasteCost,
                'variance' => $totalVariance,
                'staff_names' => $d['staff_names'],
                'variance_items' => $varianceItems,
                'cogsPctBefore' => $sales > 0 ? ($totalCostsBefore / $sales) * 100 : 0,
                'cogsPctAfter'  => $sales > 0 ? ($totalCostsAfter / $sales) * 100 : 0,

                'itemCostBar' => $itemCostBar,
                'itemCostKitchen' => $itemCostKitchen,
                'itemCostNeither' => $itemCostNeither,
                'wasteCostBar' => $wasteCostBar,
                'wasteCostKitchen' => $wasteCostKitchen,
                'wasteCostNeither' => $wasteCostNeither,

                'cogsPctBarBefore' => $sales > 0
                    ? ((($itemCostBar + $wasteCostBar) / $sales) * 100)
                    : 0,
                'cogsPctKitchenBefore' => $sales > 0
                    ? ((($itemCostKitchen + $wasteCostKitchen) / $sales) * 100)
                    : 0,
                'cogsPctNeitherBefore' => $sales > 0
                    ? ((($itemCostNeither + $wasteCostNeither) / $sales) * 100)
                    : 0,
            ];
        }, $shiftMap);

        usort($rows, fn($a, $b) => strcmp($a['opened_at'] ?? '', $b['opened_at'] ?? ''));

        return array_values($rows);
    }

    /**
     * Category is the single source of truth for station.
     *   is_bar     -> "bar"
     *   is_kitchen -> "kitchen"
     *   neither    -> null (counts toward total only)
     */
    private function stationOf($item): ?string
    {
        $category = $item->product?->category;
        if (!$category) return null;
        if ($category->is_bar) return 'bar';
        if ($category->is_kitchen) return 'kitchen';
        return null;
    }

    private function calculateItemCost($item)
    {
        $product = $item->product;
        if (!$product) return 0;

        $qty = (float) ($item->quantity ?? 1);
        $type = $item->metadata?->value ?? $item->metadata ?? 'unit';

        if (isset($item->unit_cost_at_sale) && $item->unit_cost_at_sale !== null) {
            $snap = (float) $item->unit_cost_at_sale;
            return $type === 'double' ? $snap * 2 * $qty : $snap * $qty;
        }

        if ($product->recipe && $product->recipe->is_active) {
            $recipeCost = 0.0;
            foreach ($product->recipe->ingredients as $ing) {
                $ingProduct = $ing->ingredientProduct;
                if (!$ingProduct) continue;
                $unitCost = (float) ($ingProduct->costDetails->unit_cost
                    ?? $ingProduct->cost_price
                    ?? 0);
                $recipeCost += (float) $ing->quantity * $unitCost;
            }
            return $type === 'double' ? $recipeCost * 2 * $qty : $recipeCost * $qty;
        }

        if ($type === 'bottle') return (float) $product->cost_price;

        $costModel = $product->costDetails;
        $unitCost = $costModel ? (float) $costModel->unit_cost : 0.0;
        return $type === 'double' ? $unitCost * 2 : $unitCost;
    }
}
