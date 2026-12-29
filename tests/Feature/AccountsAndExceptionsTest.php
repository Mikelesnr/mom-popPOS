<?php

namespace Tests\Feature;

use App\Enums\ShopType;
use App\Enums\UserRole;
use App\Models\LicenseExceptionRequest;
use App\Models\Shop;
use App\Models\ShopLicense;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class AccountsAndExceptionsTest extends TestCase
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

    // ------------------------------------------------------------ accountant

    public function test_only_accountants_and_the_admin_see_shop_accounts(): void
    {
        $this->shop();

        $this->actingAs($this->system(UserRole::SYSTEM_ACCOUNTANT))->getJson('/accountant')->assertOk()->assertJsonCount(1, 'shops');
        $this->actingAs($this->system(UserRole::SYSTEM_ADMIN))->getJson('/accountant')->assertOk();
        $this->actingAs($this->system(UserRole::SYSTEM_TECHNICIAN))->getJson('/accountant')->assertForbidden();
        $this->actingAs(User::factory()->create(['role' => UserRole::CASHIER, 'shop_id' => $this->shop('B')->id]))
            ->getJson('/accountant')->assertForbidden();
    }

    public function test_recording_a_payment_adds_days_after_any_time_left(): void
    {
        $shop = $this->shop();
        $accountant = $this->system(UserRole::SYSTEM_ACCOUNTANT);

        $this->actingAs($accountant)->postJson("/accountant/shops/{$shop->id}/payments", ['days' => 30])->assertOk();
        $first = ShopLicense::where('shop_id', $shop->id)->firstOrFail();
        $this->assertTrue($first->isCurrentlyValid());
        $this->assertGreaterThanOrEqual(29, $first->daysRemaining());

        // paying again before the end adds to the time left, rather than replacing it
        $this->actingAs($accountant)->postJson("/accountant/shops/{$shop->id}/payments", ['days' => 30])->assertOk();
        $this->assertGreaterThanOrEqual(59, ShopLicense::where('shop_id', $shop->id)->firstOrFail()->daysRemaining());
        $this->assertDatabaseHas('admin_license_events', ['shop_id' => $shop->id, 'action' => 'payment_recorded']);
    }

    public function test_an_overdue_shop_gets_a_reminder_at_each_owner_address(): void
    {
        Mail::fake();
        $shop = $this->shop();
        $owner = User::factory()->owner()->create(['email' => 'owner@example.test']);
        $shop->owners()->attach($owner->id);

        $this->actingAs($this->system(UserRole::SYSTEM_ACCOUNTANT))
            ->postJson("/accountant/shops/{$shop->id}/warn", [])
            ->assertOk()->assertJsonPath('sent_to', 1);

        Mail::assertSentCount(1);
        $this->assertDatabaseHas('admin_license_events', ['shop_id' => $shop->id, 'action' => 'warning_sent']);
    }

    // ------------------------------------------------------------ exceptions

    public function test_an_exception_is_requested_by_the_accountant_and_only_the_admin_decides_it(): void
    {
        $shop = $this->shop();
        $accountant = $this->system(UserRole::SYSTEM_ACCOUNTANT);
        $admin = $this->system(UserRole::SYSTEM_ADMIN);

        $this->actingAs($accountant)->postJson("/accountant/shops/{$shop->id}/exceptions", [
            'days' => 14, 'reason' => 'Owner is travelling and will pay on return',
        ])->assertCreated();

        $request = LicenseExceptionRequest::firstOrFail();
        $this->assertSame('pending', $request->status);

        $this->actingAs($accountant)->postJson("/admin/exception-requests/{$request->id}/approve", [])
            ->assertForbidden();

        $this->actingAs($admin)->postJson("/admin/exception-requests/{$request->id}/approve", ['decision_note' => 'Agreed'])
            ->assertOk();

        $this->assertSame('approved', $request->fresh()->status);
        $this->assertTrue(ShopLicense::where('shop_id', $shop->id)->firstOrFail()->isCurrentlyValid());
        $this->assertDatabaseHas('admin_license_events', ['shop_id' => $shop->id, 'action' => 'exception_approved']);
    }

    public function test_a_decided_request_cannot_be_decided_again(): void
    {
        $shop = $this->shop();
        $request = LicenseExceptionRequest::create([
            'shop_id' => $shop->id,
            'requested_by' => $this->system(UserRole::SYSTEM_ACCOUNTANT)->id,
            'days' => 7,
            'reason' => 'Test',
            'status' => 'denied',
        ]);

        $this->actingAs($this->system(UserRole::SYSTEM_ADMIN))
            ->postJson("/admin/exception-requests/{$request->id}/approve", [])
            ->assertStatus(422);
    }

    // ------------------------------------------------------------ system users

    public function test_the_admin_creates_a_system_user_who_never_chose_a_password(): void
    {
        Mail::fake();
        $admin = $this->system(UserRole::SYSTEM_ADMIN);

        $this->actingAs($admin)->postJson('/admin/users', [
            'name' => 'Farai', 'email' => 'farai@example.test', 'role' => 'system_accountant',
            'password' => 'ignored-because-the-admin-never-sets-one',
        ])->assertCreated();

        $user = User::where('email', 'farai@example.test')->firstOrFail();
        $this->assertSame(UserRole::SYSTEM_ACCOUNTANT, $user->role);
        $this->assertTrue((bool) $user->must_change_password);
        $this->assertFalse(\Illuminate\Support\Facades\Hash::check('ignored-because-the-admin-never-sets-one', $user->password));
    }

    public function test_a_new_system_user_must_choose_their_own_password_at_first_sign_in(): void
    {
        $admin = $this->system(UserRole::SYSTEM_ADMIN);
        $this->actingAs($admin)->postJson('/admin/users', [
            'name' => 'Tino', 'email' => 'tino@example.test', 'role' => 'system_staff',
        ])->assertCreated();

        $staff = User::where('email', 'tino@example.test')->firstOrFail();
        $this->actingAs($staff)->get('/dashboard')->assertRedirect('/password/change-required');
    }

    public function test_nobody_removes_their_own_account_and_only_the_admin_removes_users(): void
    {
        $admin = $this->system(UserRole::SYSTEM_ADMIN);
        $staff = $this->system(UserRole::SYSTEM_STAFF);

        $this->actingAs($admin)->deleteJson("/admin/users/{$admin->id}")->assertStatus(422);
        $this->actingAs($this->system(UserRole::SYSTEM_ACCOUNTANT))->deleteJson("/admin/users/{$staff->id}")->assertForbidden();
        $this->actingAs($admin)->deleteJson("/admin/users/{$staff->id}")->assertOk();
    }

    // ------------------------------------------------------------ receipts

    public function test_staff_devices_are_told_their_shop_name_on_the_dashboard(): void
    {
        $shop = $this->shop('Harare Central Flagship');
        $cashier = User::factory()->create(['role' => UserRole::CASHIER, 'shop_id' => $shop->id]);

        $this->actingAs($cashier)->get('/dashboard')
            ->assertInertia(fn ($page) => $page->where('shop.name', 'Harare Central Flagship'));
    }
}
