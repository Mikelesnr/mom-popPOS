<?php

namespace Tests\Feature\Expenses;

use App\Enums\ExpenseType;
use App\Enums\ShopType;
use App\Enums\UserRole;
use App\Models\Expense;
use App\Models\Shift;
use App\Models\Shop;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExpenseTest extends TestCase
{
    use RefreshDatabase;

    private function fixture(string $name = 'Shop A'): array
    {
        $shop = Shop::create([
            'name' => $name,
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
        $manager = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::MANAGER]);
        $cashier = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::CASHIER]);
        $shift = Shift::create(['shop_id' => $shop->id, 'user_id' => $manager->id, 'opened_at' => now()]);

        return compact('shop', 'manager', 'cashier', 'shift');
    }

    public function test_manager_can_create_list_update_and_delete_expense(): void
    {
        $f = $this->fixture();

        $this->actingAs($f['manager'])
            ->post('/expenses', [
                'name' => 'Ice Bags',
                'amount' => 12.50,
                'type' => ExpenseType::VARIABLE->value,
                'notes' => 'Delivered for evening shift',
            ])
            ->assertRedirect();

        $expense = Expense::where('name', 'Ice Bags')->firstOrFail();
        $this->assertSame($f['shift']->id, $expense->shift_id);

        $this->actingAs($f['manager'])
            ->getJson('/expenses/data')
            ->assertOk()
            ->assertJsonPath('expenses.data.0.name', 'Ice Bags');

        $this->actingAs($f['manager'])
            ->put("/expenses/{$expense->id}", [
                'name' => 'Ice Bags (Large)',
                'amount' => 15.00,
                'type' => ExpenseType::VARIABLE->value,
                'notes' => 'Updated',
            ])
            ->assertRedirect();

        $this->assertSame('Ice Bags (Large)', $expense->fresh()->name);

        $this->actingAs($f['manager'])
            ->delete("/expenses/{$expense->id}")
            ->assertRedirect();

        $this->assertNull(Expense::find($expense->id));
    }

    public function test_cashier_and_other_shops_cannot_manage_expenses(): void
    {
        $a = $this->fixture('Shop A');
        $b = $this->fixture('Shop B');

        $this->actingAs($a['cashier'])
            ->post('/expenses', [
                'name' => 'Unauthorized',
                'amount' => 5,
                'type' => ExpenseType::FIXED->value,
            ])
            ->assertForbidden();

        $expense = Expense::create([
            'shift_id' => $a['shift']->id,
            'user_id' => $a['manager']->id,
            'name' => 'Shop A Rent',
            'amount' => 100.00,
            'type' => ExpenseType::FIXED,
            'notes' => null,
        ]);

        $this->actingAs($b['manager'])
            ->put("/expenses/{$expense->id}", [
                'name' => 'Tampered',
                'amount' => 1,
                'type' => ExpenseType::FIXED->value,
            ])
            ->assertForbidden();

        $this->actingAs($b['manager'])
            ->delete("/expenses/{$expense->id}")
            ->assertForbidden();
    }
}
