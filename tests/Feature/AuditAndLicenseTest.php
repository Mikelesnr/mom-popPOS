<?php

namespace Tests\Feature;

use App\Enums\ShopType;
use App\Enums\UnitType;
use App\Enums\UserRole;
use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Shift;
use App\Models\Shop;
use App\Models\ShopLicense;
use App\Models\Stock;
use App\Models\Unit;
use App\Models\User;
use App\Models\WasteLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AuditAndLicenseTest extends TestCase
{
    use RefreshDatabase;

    private function shop(): Shop
    {
        return Shop::create([
            'name' => 'Audit Bar',
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
    }

    public function test_audit_data_aggregates_closed_shift_sales_bar_kitchen_costs_and_waste(): void
    {
        $shop = $this->shop();
        $manager = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::MANAGER]);

        $barCat = Category::create(['shop_id' => $shop->id, 'name' => 'Beers', 'slug' => 'beers', 'is_bar' => true]);
        $kitchenCat = Category::create(['shop_id' => $shop->id, 'name' => 'Grill', 'slug' => 'grill', 'is_kitchen' => true]);
        $unit = Unit::create(['name' => 'Single', 'conversion_rate' => 1, 'type' => UnitType::UNIT]);

        $beer = Product::create([
            'shop_id' => $shop->id,
            'category_id' => $barCat->id,
            'unit_id' => $unit->id,
            'name' => 'Lager',
            'cost_price' => 1.00,
            'selling_price' => 3.00,
        ]);
        Stock::create(['product_id' => $beer->id, 'quantity_on_hand' => 20, 'count' => 20]);
        $beer->costDetails()->create(['unit_cost' => 1.00]);

        $burger = Product::create([
            'shop_id' => $shop->id,
            'category_id' => $kitchenCat->id,
            'unit_id' => $unit->id,
            'name' => 'Burger',
            'cost_price' => 2.50,
            'selling_price' => 6.00,
        ]);
        Stock::create(['product_id' => $burger->id, 'quantity_on_hand' => 10, 'count' => 10]);
        $burger->costDetails()->create(['unit_cost' => 2.50]);

        $closedShift = Shift::create([
            'shop_id' => $shop->id,
            'user_id' => $manager->id,
            'opened_at' => now()->subHours(4),
            'closed_at' => now()->subHour(),
        ]);

        $order = Order::create([
            'id' => (string) Str::uuid(),
            'shift_id' => $closedShift->id,
            'user_id' => $manager->id,
            'total_amount' => 12.00,
            'payment_method' => 'cash',
            'status' => 'paid',
        ]);
        OrderItem::create([
            'id' => (string) Str::uuid(),
            'orderable_id' => $order->id,
            'orderable_type' => Order::class,
            'product_id' => $beer->id,
            'name' => 'Lager',
            'quantity' => 2,
            'unit_price' => 3.00,
            'subtotal' => 6.00,
            'metadata' => 'unit',
            'unit_cost_at_sale' => 1.00,
        ]);
        OrderItem::create([
            'id' => (string) Str::uuid(),
            'orderable_id' => $order->id,
            'orderable_type' => Order::class,
            'product_id' => $burger->id,
            'name' => 'Burger',
            'quantity' => 1,
            'unit_price' => 6.00,
            'subtotal' => 6.00,
            'metadata' => 'unit',
            'unit_cost_at_sale' => 2.50,
        ]);

        WasteLog::create([
            'shift_id' => $closedShift->id,
            'user_id' => $manager->id,
            'product_id' => $beer->id,
            'quantity' => 1,
            'reason' => 'Spilled',
            'metadata' => 'unit',
        ]);

        $today = now()->toDateString();
        $res = $this->actingAs($manager)
            ->getJson("/audit/data?shopId={$shop->id}&startDate={$today}&endDate={$today}")
            ->assertOk()
            ->assertJsonCount(1);

        $row = $res->json('0');
        $this->assertSame($closedShift->id, $row['shift_id']);
        $this->assertEqualsWithDelta(12.0, (float) $row['sales'], 0.001);
        $this->assertEqualsWithDelta(4.5, (float) $row['itemCost'], 0.001);
        $this->assertEqualsWithDelta(2.0, (float) $row['itemCostBar'], 0.001);
        $this->assertEqualsWithDelta(2.5, (float) $row['itemCostKitchen'], 0.001);
        $this->assertEqualsWithDelta(1.0, (float) $row['wasteCostBar'], 0.001);
    }

    public function test_license_status_grace_period_and_system_admin_update(): void
    {
        $shop = $this->shop();
        $cashier = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::CASHIER]);
        $admin = User::factory()->create(['role' => UserRole::SYSTEM_ADMIN]);

        // Grace period: no license row yet => paid_status true
        $this->actingAs($cashier)
            ->getJson("/license/status?shopId={$shop->id}")
            ->assertOk()
            ->assertJsonPath('paid_status', true);

        // Non-admin cannot update license
        $this->actingAs($cashier)
            ->patchJson("/license/{$shop->id}", [
                'paid_date' => now()->toDateString(),
                'duration_days' => 30,
                'paid_status' => true,
            ])
            ->assertForbidden();

        // System admin can set an expired/unpaid license
        $this->actingAs($admin)
            ->patchJson("/license/{$shop->id}", [
                'paid_date' => now()->subDays(40)->toDateString(),
                'duration_days' => 30,
                'paid_status' => true,
                'notes' => 'Expired test',
            ])
            ->assertOk()
            ->assertJsonPath('is_currently_valid', false);

        $this->actingAs($cashier)
            ->getJson("/license/status?shopId={$shop->id}")
            ->assertOk()
            ->assertJsonPath('paid_status', false);
    }
}
