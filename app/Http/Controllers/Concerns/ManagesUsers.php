<?php

namespace App\Http\Controllers\Concerns;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules;
use Illuminate\Validation\ValidationException;

trait ManagesUsers
{
    /**
     * Validate the fields common to creating or editing a user.
     * Pass $existing on update so the unique email rule ignores the current row.
     */
    protected function validateUserInput(Request $request, ?User $existing = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => [
                'required',
                'string',
                'lowercase',
                'email',
                'max:255',
                Rule::unique('users')->ignore($existing?->id),
            ],
            'password' => $existing
                ? ['sometimes', 'confirmed', Rules\Password::defaults()]
                : ['required', 'confirmed', Rules\Password::defaults()],
        ]);
    }

    /**
     * Trigger the standard password reset email for a user. Returns the
     * Password broker status, so the caller can turn it into a flash message
     * or JSON response.
     */
    protected function triggerPasswordResetFor(User $user): string
    {
        return Password::sendResetLink(['email' => $user->email]);
    }

    /**
     * Ensure the given 4-digit PIN is not already used by another user in the
     * same shop. PINs are hashed, so a DB unique index can't catch collisions —
     * this must be done in application code.
     *
     * Pass $excludingUserId when resetting a PIN, so re-setting a user's PIN
     * to the same value isn't rejected.
     */
    protected function assertPinIsFreeForShop(
        string $pin,
        string $shopId,
        ?string $excludingUserId = null,
    ): void {
        $query = User::where('shop_id', $shopId)->whereNotNull('pin');

        if ($excludingUserId) {
            $query->where('id', '!=', $excludingUserId);
        }

        foreach ($query->cursor() as $other) {
            if (Hash::check($pin, $other->pin)) {
                throw ValidationException::withMessages([
                    'pin' => 'That PIN is already in use at this shop. Choose another.',
                ]);
            }
        }
    }
}
