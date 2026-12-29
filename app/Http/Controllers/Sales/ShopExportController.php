<?php

namespace App\Http\Controllers\Sales;

use App\Http\Controllers\Controller;
use App\Models\Shop;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Spreadsheet (CSV) exports, so a shop is never locked in to the app. Owners,
 * shop managers and managers of the shop may download them.
 */
class ShopExportController extends Controller
{
    public function sales(Request $request, Shop $shop): StreamedResponse
    {
        Gate::authorize('management', $shop->id);
        [$from, $to] = $this->range($request);

        $orders = DB::table('orders')
            ->join('shifts', 'orders.shift_id', '=', 'shifts.id')
            ->where('shifts.shop_id', $shop->id)
            ->whereBetween('orders.created_at', [$from, $to])
            ->get(['orders.created_at', 'orders.total_amount', 'orders.payment_method', 'orders.status'])
            ->map(fn ($r) => ['Sale', $r->created_at, '', $r->total_amount, $r->payment_method, $r->status]);

        // Synced closed/deferred/void tables live in `tables`; active open tabs stay in staff Dexie.
        $tables = DB::table('tables')
            ->join('shifts', 'tables.shift_id', '=', 'shifts.id')
            ->where('shifts.shop_id', $shop->id)
            ->where('tables.status', '!=', 'open')
            ->whereBetween('tables.created_at', [$from, $to])
            ->get(['tables.created_at', 'tables.name', 'tables.total_amount', 'tables.payment_method', 'tables.status'])
            ->map(fn ($r) => ['Table', $r->created_at, $r->name, $r->total_amount, $r->payment_method, $r->status]);

        $rows = $orders->concat($tables)->sortBy(fn ($r) => $r[1])->values();

        return $this->csv(
            "sales-{$from->toDateString()}-to-{$to->toDateString()}.csv",
            ['Type', 'Date', 'Table', 'Total', 'Payment method', 'Status'],
            $rows->all(),
        );
    }

    public function stock(Request $request, Shop $shop): StreamedResponse
    {
        Gate::authorize('management', $shop->id);

        $rows = DB::table('products')
            ->leftJoin('stocks', 'stocks.product_id', '=', 'products.id')
            ->where('products.shop_id', $shop->id)
            ->orderBy('products.name')
            ->get([
                'products.name', 'products.cost_price', 'products.selling_price',
                'stocks.quantity_on_hand', 'stocks.count',
            ])
            ->map(fn ($r) => [$r->name, $r->cost_price, $r->selling_price, $r->quantity_on_hand ?? 0, $r->count ?? 0])
            ->all();

        return $this->csv(
            'stock-' . now()->toDateString() . '.csv',
            ['Product', 'Cost price', 'Selling price', 'On hand', 'Last counted'],
            $rows,
        );
    }

    private function range(Request $request): array
    {
        $to = $request->query('to') ? Carbon::parse($request->query('to'))->endOfDay() : now()->endOfDay();
        $from = $request->query('from') ? Carbon::parse($request->query('from'))->startOfDay() : (clone $to)->subDays(30)->startOfDay();
        return [$from, $to];
    }

    private function csv(string $filename, array $header, array $rows): StreamedResponse
    {
        return response()->streamDownload(function () use ($header, $rows) {
            $out = fopen('php://output', 'w');
            fputcsv($out, $header);
            foreach ($rows as $row) {
                fputcsv($out, $row);
            }
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv']);
    }
}
