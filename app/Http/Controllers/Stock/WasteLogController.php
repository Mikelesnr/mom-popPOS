<?php

namespace App\Http\Controllers\Stock;

use App\Http\Controllers\Controller;
use App\Models\WasteLog;
use App\Models\Shift;
use App\Models\Product;
use App\Models\OrderItem; // Import OrderItem for the fake object
use App\Services\UnitDeductionService;
use App\Services\LiquorDeductionService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Auth;
use App\Services\DeductionRouter;

class WasteLogController extends Controller
{
    public function __construct(
        protected UnitDeductionService $unitService,
        protected LiquorDeductionService $liquorService
    ) {}

    public function store(Request $request)
    {
        $validated = $request->validate([
            'product_id' => 'required|exists:products,id',
            'quantity' => 'required|numeric|min:0.01',
            'reason' => 'required|string|max:255',
            'metadata' => 'required|in:unit,shot,double,bottle',
        ]);

        $product = Product::find($validated['product_id']);
        if (!$product) {
            return redirect()->back()->withErrors(['product_id' => 'The selected product does not exist.']);
        }

        $activeShift = Shift::where('shop_id', Auth::user()->shop_id)
            ->whereNull('closed_at')
            ->latest()
            ->firstOrFail();

        return DB::transaction(function () use ($validated, $activeShift) {
            WasteLog::create([
                'shift_id' => $activeShift->id,
                'user_id' => Auth::id(),
                'product_id' => $validated['product_id'],
                'quantity' => $validated['quantity'],
                'reason' => $validated['reason'],
                'metadata' => $validated['metadata'],
            ]);

            $fakeOrderItem = new OrderItem([
                'product_id' => $validated['product_id'],
                'quantity' => $validated['quantity'],
                'metadata' => $validated['metadata'],
            ]);

            app(DeductionRouter::class)->route($fakeOrderItem, $validated['metadata']);

            return redirect()->back()->with('success', 'Waste log created and stock updated successfully.');
        });
    }
}
