<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ForcedPasswordChangeTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_with_must_change_password_is_redirected_until_password_is_updated(): void
    {
        $user = User::factory()->owner()->create([
            'password' => Hash::make('TempPass123!'),
            'must_change_password' => true,
        ]);

        // Visiting dashboard redirects to forced password change screen
        $this->actingAs($user)
            ->get('/dashboard')
            ->assertRedirect(route('password.change-required'));

        $this->actingAs($user)
            ->get('/password/change-required')
            ->assertOk();

        // Wrong current password fails validation
        $this->actingAs($user)
            ->from('/password/change-required')
            ->put('/password/change-required', [
                'current_password' => 'WrongPass!',
                'password' => 'BrandNewPass123!',
                'password_confirmation' => 'BrandNewPass123!',
            ])
            ->assertSessionHasErrors('current_password');

        // Updating password with valid current_password clears must_change_password
        $this->actingAs($user)
            ->put('/password/change-required', [
                'current_password' => 'TempPass123!',
                'password' => 'BrandNewPass123!',
                'password_confirmation' => 'BrandNewPass123!',
            ])
            ->assertRedirect(route('dashboard'));

        $user->refresh();
        $this->assertFalse((bool) $user->must_change_password);
        $this->assertTrue(Hash::check('BrandNewPass123!', $user->password));

        // Dashboard is now accessible
        $this->actingAs($user)
            ->get('/dashboard')
            ->assertOk();
    }
}
