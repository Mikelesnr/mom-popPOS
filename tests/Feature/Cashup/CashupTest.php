<?php

namespace Tests\Feature\Cashup;

use App\Enums\ShopType;
use App\Enums\UserRole;
use App\Models\Order;
use App\Models\PaymentMethod;
use App\Models\Shift;
use App\Models\ShiftPayment;
use App\Models\Shop;
use App\Models\Table;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class CashupTest extends TestCase
{
    use RefreshDatabase;

    private function fixture(): array
    {
        $shop = Shop::create([
            'name' => 'Cashup Bar',
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
        $manager = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::MANAGER]);
        $cashier = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::CASHIER]);
        $shift = Shift::create(['shop_id' => $shop->id, 'user_id' => $manager->id, 'opened_at' => now()]);

        $cash = PaymentMethod::create(['name' => 'Cash', 'slug' => 'cash', 'is_active' => true]);
        $ecocash = PaymentMethod::create(['name' => 'EcoCash', 'slug' => 'ecocash', 'is_active' => true]);

        return compact('shop', 'manager', 'cashier', 'shift', 'cash', 'ecocash');
    }

    public function test_cashier_cannot_access_cashup_endpoints(): void
    {
        $f = $this->fixture();

        $this->actingAs($f['cashier'])->getJson("/cashup/{$f['shift']->id}")->assertForbidden();
        $this->actingAs($f['cashier'])->postJson("/cashup/{$f['shift']->id}/close", ['totals' => ['cash' => 10]])->assertForbidden();
    }

    public function test_manager_can_view_shift_summary_close_deferred_table_and_close_shift(): void
    {
        $f = $this->fixture();

        Order::create([
            'id' => (string) Str::uuid(),
            'shift_id' => $f['shift']->id,
            'user_id' => $f['cashier']->id,
            'total_amount' => 25.00,
            'payment_method' => 'cash',
            'status' => 'paid',
        ]);

        $deferredTable = Table::create([
            'id' => (string) Str::uuid(),
            'shift_id' => $f['shift']->id,
            'user_id' => $f['cashier']->id,
            'name' => 'Tab 1',
            'total_amount' => 15.00,
            'payment_method' => null,
            'status' => 'deferred',
        ]);

        Table::create([
            'id' => (string) Str::uuid(),
            'shift_id' => $f['shift']->id,
            'user_id' => $f['cashier']->id,
            'name' => 'Void Tab',
            'total_amount' => 10.00,
            'payment_method' => null,
            'status' => 'void',
        ]);

        $this->actingAs($f['manager'])
            ->getJson("/cashup/{$f['shift']->id}")
            ->assertOk()
            ->assertJsonPath('shop_name', 'Cashup Bar')
            ->assertJsonPath('summary.totals_by_method.cash', 25)
            ->assertJsonCount(1, 'summary.deferred_tables')
            ->assertJsonCount(1, 'summary.voided_tables');

        // Settle the deferred table
        $this->actingAs($f['manager'])
            ->postJson("/cashup/table/{$deferredTable->id}/close", [
                'method' => 'ecocash',
                'current_shift_id' => $f['shift']->id,
            ])
            ->assertOk();

        $this->assertDatabaseHas('tables', [
            'id' => $deferredTable->id,
            'status' => 'closed',
            'payment_method' => 'ecocash',
        ]);

        // Close the shift with blind reconciliation totals
        $this->actingAs($f['manager'])
            ->postJson("/cashup/{$f['shift']->id}/close", [
                'totals' => [
                    'cash' => 25.00,
                    'ecocash' => 15.00,
                ],
            ])
            ->assertOk()
            ->assertJsonPath('message', 'Shift closed successfully');

        $this->assertNotNull($f['shift']->fresh()->closed_at);
        $this->assertSame(2, ShiftPayment::where('shift_id', $f['shift']->id)->count());

        // History lists closed shifts for this shop
        $this->actingAs($f['manager'])
            ->getJson('/cashup/history/all')
            ->assertOk()
            ->assertJsonCount(1);
    }
}
