<?php

namespace Tests\Feature;

use App\Enums\ShopType;
use App\Enums\UserRole;
use App\Mail\OwnerInvitationMail;
use App\Models\AdminLicenseEvent;
use App\Models\Shop;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class AdminAndStaffTest extends TestCase
{
    use RefreshDatabase;

    private function shop(string $name = 'Harare Pub'): Shop
    {
        return Shop::create([
            'name' => $name,
            'shop_type' => ShopType::BAR,
            'latitude' => -17.8292,
            'longitude' => 31.0522,
            'allowed_radius' => 150,
        ]);
    }

    public function test_system_admin_can_list_activate_extend_and_deactivate_shop_licenses(): void
    {
        $shop = $this->shop();
        $admin = User::factory()->create(['role' => UserRole::SYSTEM_ADMIN]);
        $owner = User::factory()->owner()->create();

        // Non-admin blocked
        $this->actingAs($owner)->getJson('/admin/shops')->assertForbidden();

        $this->actingAs($admin)
            ->getJson('/admin/shops?q=Harare')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Harare Pub');

        $this->actingAs($admin)
            ->postJson("/admin/shops/{$shop->id}/license/activate", ['days' => 30, 'notes' => 'Paid cash'])
            ->assertOk()
            ->assertJsonPath('is_currently_valid', true);

        $this->actingAs($admin)
            ->postJson("/admin/shops/{$shop->id}/license/extend", ['days' => 15])
            ->assertOk()
            ->assertJsonPath('license.duration_days', 45);

        $this->actingAs($admin)
            ->postJson("/admin/shops/{$shop->id}/license/deactivate", ['notes' => 'Paused'])
            ->assertOk()
            ->assertJsonPath('is_currently_valid', false);

        $this->assertSame(3, AdminLicenseEvent::where('shop_id', $shop->id)->count());
    }

    public function test_system_staff_can_view_shops_read_only_and_cannot_renew_or_manage_users(): void
    {
        $shop = $this->shop();
        $staff = User::factory()->create(['role' => UserRole::SYSTEM_STAFF, 'shop_id' => null]);

        $this->actingAs($staff)
            ->getJson('/admin/shops')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Harare Pub')
            ->assertJsonMissingPath('data.0.last_renewed_by');

        $this->actingAs($staff)->postJson("/admin/shops/{$shop->id}/license/activate", ['days' => 30])->assertForbidden();
        $this->actingAs($staff)->postJson("/admin/shops/{$shop->id}/license/extend", ['days' => 15])->assertForbidden();
        $this->actingAs($staff)->postJson("/admin/shops/{$shop->id}/license/deactivate")->assertForbidden();
        $this->actingAs($staff)->getJson('/admin/users')->assertForbidden();
        $this->actingAs($staff)->getJson('/admin/exception-requests')->assertForbidden();
    }

    public function test_accountant_can_renew_and_extend_licenses_and_admin_sees_who_renewed(): void
    {
        $shop = $this->shop();
        $accountant = User::factory()->create([
            'name' => 'Chipo Accountant',
            'role' => UserRole::SYSTEM_ACCOUNTANT,
            'shop_id' => null,
        ]);
        $admin = User::factory()->create([
            'name' => 'Michael Admin',
            'role' => UserRole::SYSTEM_ADMIN,
            'shop_id' => null,
        ]);

        // Accountant sees shop list without last_renewed_by
        $this->actingAs($accountant)
            ->getJson('/admin/shops')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Harare Pub')
            ->assertJsonMissingPath('data.0.last_renewed_by');

        // Accountant can activate (30d) and extend a license, but cannot deactivate or override manually
        $this->actingAs($accountant)
            ->postJson("/admin/shops/{$shop->id}/license/activate", ['days' => 30])
            ->assertOk()
            ->assertJsonPath('is_currently_valid', true);

        $this->travel(2)->seconds();

        $this->actingAs($accountant)
            ->postJson("/admin/shops/{$shop->id}/license/extend", ['days' => 15, 'notes' => 'EcoCash ref 99'])
            ->assertOk()
            ->assertJsonPath('license.duration_days', 45);

        $this->actingAs($accountant)->postJson("/admin/shops/{$shop->id}/license/deactivate")->assertForbidden();
        $this->actingAs($accountant)->patchJson("/admin/shops/{$shop->id}/license", [
            'paid_date' => now()->toDateString(),
            'duration_days' => 10,
            'paid_status' => true,
        ])->assertForbidden();

        // Admin sees who renewed the license on GET /admin/shops
        $this->actingAs($admin)
            ->getJson('/admin/shops')
            ->assertOk()
            ->assertJsonPath('data.0.last_renewed_by.name', 'Chipo Accountant')
            ->assertJsonPath('data.0.last_renewed_by.role', 'system_accountant')
            ->assertJsonPath('data.0.last_renewed_by.action', 'extend')
            ->assertJsonPath('data.0.last_renewed_by.days', 15);
    }

    public function test_system_admin_user_management_respects_platform_roles(): void
    {
        $admin = User::factory()->create(['role' => UserRole::SYSTEM_ADMIN]);

        $this->actingAs($admin)
            ->post('/admin/users', [
                'name' => 'Tech Support',
                'email' => 'tech@example.com',
                'password' => 'StrongPass123!',
                'password_confirmation' => 'StrongPass123!',
                'role' => 'system_technician',
            ])
            ->assertRedirect();

        $tech = User::where('email', 'tech@example.com')->firstOrFail();
        $this->assertSame(UserRole::SYSTEM_TECHNICIAN, $tech->role);

        $this->actingAs($admin)
            ->getJson('/admin/users')
            ->assertOk()
            ->assertJsonFragment(['email' => 'tech@example.com']);
    }

    public function test_owner_and_manager_staff_hierarchy_and_co_owner_invitations(): void
    {
        Mail::fake();

        $shop = $this->shop();
        $owner = User::factory()->owner()->create();
        $shop->owners()->attach($owner->id);

        // Owner creates a manager
        $this->actingAs($owner)
            ->post('/staff', [
                'name' => 'Store Manager',
                'email' => 'manager@example.com',
                'password' => 'StrongPass123!',
                'password_confirmation' => 'StrongPass123!',
                'role' => 'manager',
                'shop_id' => $shop->id,
                'pin' => '1234',
            ])
            ->assertRedirect();

        $manager = User::where('email', 'manager@example.com')->firstOrFail();

        // Manager creates a cashier, but cannot create another manager
        $this->actingAs($manager)
            ->post('/staff', [
                'name' => 'Till Cashier',
                'email' => 'cashier@example.com',
                'password' => 'StrongPass123!',
                'password_confirmation' => 'StrongPass123!',
                'role' => 'cashier',
                'shop_id' => $shop->id,
                'pin' => '5678',
            ])
            ->assertRedirect();

        $this->actingAs($manager)
            ->post('/staff', [
                'name' => 'Other Manager',
                'email' => 'm2@example.com',
                'password' => 'StrongPass123!',
                'password_confirmation' => 'StrongPass123!',
                'role' => 'manager',
                'shop_id' => $shop->id,
                'pin' => '9999',
            ])
            ->assertForbidden();

        // Owner invites a new co-owner and sends OwnerInvitationMail
        $res = $this->actingAs($owner)
            ->postJson("/shops/{$shop->id}/owners", [
                'name' => 'Co Owner',
                'email' => 'coowner@example.com',
            ])
            ->assertCreated();

        $coOwnerId = $res->json('id');
        Mail::assertSent(OwnerInvitationMail::class, fn($mail) => $mail->hasTo('coowner@example.com'));

        $this->actingAs($owner)
            ->getJson("/shops/{$shop->id}/owners")
            ->assertOk()
            ->assertJsonCount(2);

        // Owner can remove the co-owner, but cannot remove themselves
        $this->actingAs($owner)
            ->deleteJson("/shops/{$shop->id}/owners/{$owner->id}")
            ->assertStatus(422);

        $this->actingAs($owner)
            ->deleteJson("/shops/{$shop->id}/owners/{$coOwnerId}")
            ->assertNoContent();
    }
}
