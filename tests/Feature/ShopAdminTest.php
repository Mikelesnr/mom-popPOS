<?php

namespace Tests\Feature;

use App\Enums\OrderStatus;
use App\Enums\ShopType;
use App\Enums\TableStatus;
use App\Enums\UserRole;
use App\Models\Order;
use App\Models\Shift;
use App\Models\Shop;
use App\Models\ShopDevice;
use App\Models\Table;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class ShopAdminTest extends TestCase
{
    use RefreshDatabase;

    private function shop(string $name = 'Harare Central'): Shop
    {
        return Shop::create([
            'name' => $name,
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
    }

    private function staff(Shop $shop, UserRole $role): User
    {
        return User::factory()->create(['shop_id' => $shop->id, 'role' => $role]);
    }

    private function pair(User $user, string $deviceId): void
    {
        $this->actingAs($user)->postJson('/devices/poll', ['device_id' => $deviceId, 'name' => 'Bar'])->assertOk();
    }

    // ------------------------------------------------------------ device list

    public function test_managers_and_owners_see_every_device_in_their_shop(): void
    {
        $shop = $this->shop();
        $this->pair($this->staff($shop, UserRole::CASHIER), (string) Str::uuid());

        foreach ([$this->staff($shop, UserRole::SHOP_MANAGER), $this->staff($shop, UserRole::MANAGER)] as $user) {
            $this->actingAs($user)->getJson("/shops/{$shop->id}/devices")
                ->assertOk()->assertJsonCount(1, 'devices');
        }
    }

    public function test_cashiers_and_other_shops_cannot_see_the_device_list(): void
    {
        $shop = $this->shop('A');
        $other = $this->shop('B');

        $this->actingAs($this->staff($shop, UserRole::CASHIER))
            ->getJson("/shops/{$shop->id}/devices")->assertForbidden();
        $this->actingAs($this->staff($other, UserRole::SHOP_MANAGER))
            ->getJson("/shops/{$shop->id}/devices")->assertForbidden();
    }

    // ------------------------------------------------------------ removing

    public function test_a_removed_device_is_refused_on_poll_and_on_sales_uploads(): void
    {
        $shop = $this->shop();
        $device = (string) Str::uuid();
        $cashier = $this->staff($shop, UserRole::CASHIER);
        $this->pair($cashier, $device);

        $this->actingAs($this->staff($shop, UserRole::SHOP_MANAGER))
            ->postJson("/shops/{$shop->id}/devices/{$device}/wipe")
            ->assertOk()->assertJsonPath('removed', true);

        $this->assertNotNull(ShopDevice::find($device)->blacklisted_at);

        $this->actingAs($cashier)->postJson('/devices/poll', ['device_id' => $device])
            ->assertStatus(403)->assertJsonPath('error', 'device_blacklisted');

        $this->actingAs($cashier)
            ->withHeaders(['X-Device-Id' => $device])
            ->postJson('/sales/sync-orders', ['orders' => []])
            ->assertStatus(403)->assertJsonPath('error', 'device_blacklisted');
    }

    public function test_a_removed_device_stays_refused_even_when_it_claims_another_shop(): void
    {
        $shop = $this->shop('A');
        $other = $this->shop('B');
        $device = (string) Str::uuid();
        $this->pair($this->staff($shop, UserRole::CASHIER), $device);
        $this->actingAs($this->staff($shop, UserRole::MANAGER))->postJson("/shops/{$shop->id}/devices/{$device}/wipe")->assertOk();

        $this->actingAs($this->staff($other, UserRole::CASHIER))
            ->postJson('/devices/poll', ['device_id' => $device])
            ->assertStatus(403);
    }

    public function test_managers_cannot_remove_a_device_from_another_shop(): void
    {
        $shop = $this->shop('A');
        $other = $this->shop('B');
        $device = (string) Str::uuid();
        $this->pair($this->staff($shop, UserRole::CASHIER), $device);

        $this->actingAs($this->staff($other, UserRole::MANAGER))
            ->postJson("/shops/{$other->id}/devices/{$device}/wipe")
            ->assertNotFound();
        $this->assertNull(ShopDevice::find($device)->blacklisted_at);
    }

    public function test_managers_can_reactivate_a_removed_device(): void
    {
        $shop = $this->shop();
        $other = $this->shop('Other');
        $device = (string) Str::uuid();
        $cashier = $this->staff($shop, UserRole::CASHIER);
        $manager = $this->staff($shop, UserRole::SHOP_MANAGER);
        $this->pair($cashier, $device);

        $this->actingAs($manager)->postJson("/shops/{$shop->id}/devices/{$device}/wipe")->assertOk();
        $this->actingAs($cashier)->postJson('/devices/poll', ['device_id' => $device])->assertForbidden();

        // Another shop's manager cannot reactivate this shop's device
        $this->actingAs($this->staff($other, UserRole::SHOP_MANAGER))
            ->postJson("/shops/{$other->id}/devices/{$device}/reactivate")
            ->assertNotFound();

        $this->actingAs($manager)
            ->postJson("/shops/{$shop->id}/devices/{$device}/reactivate")
            ->assertOk()
            ->assertJsonPath('reactivated', true);

        $this->assertNull(ShopDevice::find($device)->blacklisted_at);
        $this->actingAs($cashier)->postJson('/devices/poll', ['device_id' => $device])->assertOk();
    }

    // ------------------------------------------------------------ tax

    public function test_a_shop_manager_sets_and_clears_the_tax_rate(): void
    {
        $shop = $this->shop();
        $manager = $this->staff($shop, UserRole::SHOP_MANAGER);

        $this->actingAs($manager)->patchJson("/shops/{$shop->id}/tax", ['tax_rate' => 15])
            ->assertOk()->assertJsonPath('tax_rate', '15.00');
        $this->actingAs($manager)->patchJson("/shops/{$shop->id}/tax", ['tax_rate' => null])
            ->assertOk()->assertJsonPath('tax_rate', null);
    }

    public function test_the_tax_rate_must_be_a_sensible_percentage_and_cashiers_cannot_set_it(): void
    {
        $shop = $this->shop();
        $manager = $this->staff($shop, UserRole::MANAGER);

        $this->actingAs($manager)->patchJson("/shops/{$shop->id}/tax", ['tax_rate' => 150])->assertStatus(422);
        $this->actingAs($manager)->patchJson("/shops/{$shop->id}/tax", ['tax_rate' => -1])->assertStatus(422);
        $this->actingAs($this->staff($shop, UserRole::CASHIER))
            ->patchJson("/shops/{$shop->id}/tax", ['tax_rate' => 10])->assertForbidden();
    }

    public function test_devices_are_told_the_tax_rate_with_every_poll(): void
    {
        $shop = $this->shop();
        $shop->update(['tax_rate' => 12.5]);

        $this->actingAs($this->staff($shop, UserRole::CASHIER))
            ->postJson('/devices/poll', ['device_id' => (string) Str::uuid()])
            ->assertOk()->assertJsonPath('shop_settings.tax_rate', '12.50');
    }

    // ------------------------------------------------------------ exports

    public function test_owners_and_managers_can_download_sales_and_stock_and_others_cannot(): void
    {
        $shop = $this->shop();
        $owner = User::factory()->owner()->create();
        $shop->owners()->attach($owner->id);
        $cashier = $this->staff($shop, UserRole::CASHIER);

        $shift = Shift::create([
            'shop_id' => $shop->id,
            'user_id' => $cashier->id,
            'opened_at' => now()->subHour(),
        ]);

        Order::create([
            'id' => (string) Str::uuid(),
            'shift_id' => $shift->id,
            'user_id' => $cashier->id,
            'total_amount' => 14.50,
            'payment_method' => 'cash',
            'status' => OrderStatus::Paid,
        ]);

        Table::create([
            'id' => (string) Str::uuid(),
            'shift_id' => $shift->id,
            'user_id' => $cashier->id,
            'name' => 'Patio 4',
            'total_amount' => 28.00,
            'payment_method' => 'ecocash',
            'status' => TableStatus::Closed,
        ]);

        Table::create([
            'id' => (string) Str::uuid(),
            'shift_id' => $shift->id,
            'user_id' => $cashier->id,
            'name' => 'Live Open Tab',
            'total_amount' => 9.00,
            'payment_method' => 'cash',
            'status' => TableStatus::Open,
        ]);

        $response = $this->actingAs($owner)->get("/shops/{$shop->id}/exports/sales.csv");
        $response->assertOk()->assertHeader('content-type', 'text/csv; charset=UTF-8');

        $csv = $response->streamedContent();
        $this->assertStringContainsString('Type,Date,Table,Total,"Payment method",Status', $csv);
        $this->assertStringContainsString('Sale,', $csv);
        $this->assertStringContainsString('Table,', $csv);
        $this->assertStringContainsString('Patio 4', $csv);
        $this->assertStringNotContainsString('Live Open Tab', $csv);

        $this->actingAs($this->staff($shop, UserRole::SHOP_MANAGER))->get("/shops/{$shop->id}/exports/stock.csv")
            ->assertOk();
        $this->actingAs($cashier)->get("/shops/{$shop->id}/exports/sales.csv")
            ->assertForbidden();
    }

    // ------------------------------------------------------------ PIN

    public function test_nobody_resets_their_own_pin(): void
    {
        $shop = $this->shop();
        $manager = $this->staff($shop, UserRole::MANAGER);

        $this->actingAs($manager)->postJson("/staff/{$manager->id}/reset-pin", ['pin' => '4321'])
            ->assertForbidden();
    }

    public function test_a_manager_resets_a_cashiers_pin(): void
    {
        $shop = $this->shop();
        $manager = $this->staff($shop, UserRole::MANAGER);
        $cashier = $this->staff($shop, UserRole::CASHIER);

        $this->actingAs($manager)->postJson("/staff/{$cashier->id}/reset-pin", ['pin' => '4321'])
            ->assertOk();
    }
}
