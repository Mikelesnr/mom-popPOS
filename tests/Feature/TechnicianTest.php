<?php

namespace Tests\Feature;

use App\Enums\ShopType;
use App\Enums\UserRole;
use App\Models\Shop;
use App\Models\ShopDevice;
use App\Models\User;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Tests\TestCase;

class TechnicianTest extends TestCase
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

    private function system(UserRole $role): User
    {
        return User::factory()->create(['role' => $role, 'shop_id' => null]);
    }

    public function test_only_technician_and_admin_can_access_technician_console(): void
    {
        $shop = $this->shop();

        $this->actingAs($this->system(UserRole::SYSTEM_TECHNICIAN))
            ->getJson('/technician/overview')
            ->assertOk()
            ->assertJsonStructure([
                'health' => ['overall', 'database', 'cache', 'queue', 'mesh'],
                'traffic' => ['requests_5m', 'requests_60m', 'errors_5xx_60m', 'series'],
                'activity' => ['total_shops', 'online_devices', 'disabled_devices'],
                'shops',
            ]);

        $this->actingAs($this->system(UserRole::SYSTEM_ADMIN))
            ->getJson('/technician/overview')
            ->assertOk();

        foreach ([UserRole::SYSTEM_STAFF, UserRole::SYSTEM_ACCOUNTANT, UserRole::OWNER] as $role) {
            $this->actingAs($this->system($role))->getJson('/technician/overview')->assertForbidden();
        }

        $manager = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::SHOP_MANAGER]);
        $this->actingAs($manager)->getJson('/technician/overview')->assertForbidden();
    }

    public function test_technician_can_open_shop_and_send_password_reset_to_owner_or_manager(): void
    {
        Notification::fake();

        $shop = $this->shop('Borrowdale Lounge');
        $otherShop = $this->shop('Bulawayo Pub');
        $tech = $this->system(UserRole::SYSTEM_TECHNICIAN);

        $owner = User::factory()->owner()->create(['email' => 'owner@borrowdale.test']);
        $shop->owners()->attach($owner->id);

        $shopManager = User::factory()->create([
            'shop_id' => $shop->id,
            'role' => UserRole::SHOP_MANAGER,
            'email' => 'sm@borrowdale.test',
        ]);
        $cashier = User::factory()->create([
            'shop_id' => $shop->id,
            'role' => UserRole::CASHIER,
            'email' => 'cashier@borrowdale.test',
        ]);
        $otherOwner = User::factory()->owner()->create(['email' => 'other@bulawayo.test']);
        $otherShop->owners()->attach($otherOwner->id);

        $this->actingAs($tech)
            ->getJson("/technician/shops/{$shop->id}")
            ->assertOk()
            ->assertJsonPath('shop.name', 'Borrowdale Lounge')
            ->assertJsonCount(2, 'accounts')
            ->assertJsonFragment(['email' => 'owner@borrowdale.test', 'role' => 'owner'])
            ->assertJsonFragment(['email' => 'sm@borrowdale.test', 'role' => 'shop_manager']);

        $this->actingAs($tech)
            ->postJson("/technician/shops/{$shop->id}/users/{$owner->id}/send-password-reset")
            ->assertOk()
            ->assertJsonPath('ok', true);

        $this->actingAs($tech)
            ->postJson("/technician/shops/{$shop->id}/users/{$shopManager->id}/send-password-reset")
            ->assertOk()
            ->assertJsonPath('ok', true);

        Notification::assertSentTo($owner, ResetPassword::class);
        Notification::assertSentTo($shopManager, ResetPassword::class);

        // Cashiers, other-shop owners, and system admins cannot be reset via a shop endpoint
        $this->actingAs($tech)
            ->postJson("/technician/shops/{$shop->id}/users/{$cashier->id}/send-password-reset")
            ->assertForbidden();

        $this->actingAs($tech)
            ->postJson("/technician/shops/{$shop->id}/users/{$otherOwner->id}/send-password-reset")
            ->assertForbidden();

        $this->actingAs($tech)
            ->postJson("/technician/shops/{$shop->id}/users/{$this->system(UserRole::SYSTEM_ADMIN)->id}/send-password-reset")
            ->assertForbidden();
    }

    public function test_technician_can_disable_stolen_device_and_reactivate_it(): void
    {
        $shop = $this->shop();
        $tech = $this->system(UserRole::SYSTEM_TECHNICIAN);
        $cashier = User::factory()->create(['shop_id' => $shop->id, 'role' => UserRole::CASHIER]);
        $deviceId = (string) Str::uuid();

        $this->actingAs($cashier)
            ->postJson('/devices/poll', ['device_id' => $deviceId, 'name' => 'Owner Tablet'])
            ->assertOk();

        $this->actingAs($tech)
            ->postJson("/technician/shops/{$shop->id}/devices/{$deviceId}/disable")
            ->assertOk()
            ->assertJsonPath('disabled', true);

        $this->assertNotNull(ShopDevice::find($deviceId)->blacklisted_at);

        // Stolen device is immediately refused on poll and sales sync
        $this->actingAs($cashier)
            ->postJson('/devices/poll', ['device_id' => $deviceId])
            ->assertStatus(403)
            ->assertJsonPath('error', 'device_blacklisted');

        $this->actingAs($cashier)
            ->withHeaders(['X-Device-Id' => $deviceId])
            ->postJson('/sales/sync-orders', ['orders' => []])
            ->assertStatus(403);

        // Reactivate once recovered
        $this->actingAs($tech)
            ->postJson("/technician/shops/{$shop->id}/devices/{$deviceId}/reactivate")
            ->assertOk()
            ->assertJsonPath('reactivated', true);

        $this->actingAs($cashier)
            ->postJson('/devices/poll', ['device_id' => $deviceId])
            ->assertOk();
    }
}
