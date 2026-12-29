<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ManagesUsers;
use App\Models\User;
use App\Enums\UserRole;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules;

class StaffController extends Controller
{
    use ManagesUsers;

    /**
     * Tenant roles only. System roles are managed by AdminUserController.
     */
    private const ASSIGNABLE_ROLES = [
        'shop_manager',
        'manager',
        'cashier',
        'staff',
        'bartender',
        'waiter',
        'owner',
    ];

    /**
     * Which roles the authenticated tenant user may assign. Mirrors the
     * frontend's StaffCreateForm::availableRoles exactly.
     */
    private function assignableRolesFor(string $authRole): array
    {
        return match ($authRole) {
            'owner'        => ['shop_manager', 'manager', 'cashier', 'staff', 'bartender', 'waiter', 'owner'],
            'shop_manager' => ['manager', 'cashier', 'staff', 'bartender', 'waiter'],
            'manager'      => ['cashier', 'staff', 'bartender', 'waiter'],
            default        => [],
        };
    }

    public function index(Request $request)
    {
        Gate::authorize('management');

        $accessibleShops = $request->user()->getAccessibleShopIds();

        $query = User::whereIn('shop_id', $accessibleShops)
            ->whereIn('role', array_map(fn($r) => UserRole::from($r), self::ASSIGNABLE_ROLES));

        if ($request->filled('shop_id')) {
            if (!in_array($request->shop_id, $accessibleShops, true)) {
                abort(403, 'You do not have permission to view staff for this shop.');
            }
            $query->where('shop_id', $request->shop_id);
        }

        $staff = $query
            ->select('id', 'name', 'email', 'role', 'shop_id', 'created_at')
            ->orderBy('name')
            ->get()
            ->map(fn(User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'role' => $u->role->value,
                'shop_id' => $u->shop_id,
                'has_pin' => (bool) $u->pin,
                'created_at' => optional($u->created_at)->toIso8601String(),
            ]);

        return response()->json($staff);
    }

    public function store(Request $request)
    {
        Gate::authorize('management');

        $authUser = $request->user();
        $authRole = $authUser->role->value;

        $request->validate([
            'role' => ['required', Rule::in(self::ASSIGNABLE_ROLES)],
            'shop_id' => ['required', 'uuid', 'exists:shops,id'],
            'pin' => ['required', 'digits:4'],
        ]);

        $allowedRoles = $this->assignableRolesFor($authRole);
        if (!in_array($request->role, $allowedRoles, true)) {
            abort(403, "You do not have permission to assign the '{$request->role}' role.");
        }

        $accessibleShops = $authUser->getAccessibleShopIds();
        if (!in_array($request->shop_id, $accessibleShops, true)) {
            abort(403, 'You do not have permission to add staff to this shop.');
        }

        $this->assertPinIsFreeForShop($request->pin, $request->shop_id);

        $validated = $this->validateUserInput($request);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => Hash::make($validated['password']),
            'role' => UserRole::from($request->role),
            'shop_id' => $request->shop_id,
            'pin' => $request->pin, // hashed by the setPinAttribute mutator
            'email_verified_at' => now(),
        ]);

        Log::info('staff_created', [
            'by' => $authUser->id,
            'for' => $user->id,
            'shop_id' => $request->shop_id,
            'role' => $request->role,
        ]);

        return back()->with('success', 'Staff member created successfully.');
    }

    public function update(Request $request, User $user)
    {
        Gate::authorize('management');

        $authUser = $request->user();
        if (!in_array($user->shop_id, $authUser->getAccessibleShopIds(), true)) {
            abort(403, 'You do not have permission to modify this staff member.');
        }

        // Cannot touch a role at or above your own.
        $allowedRoles = $this->assignableRolesFor($authUser->role->value);
        if (!in_array($user->role->value, $allowedRoles, true)) {
            abort(403, 'You do not have permission to modify this staff member.');
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'role' => ['sometimes', Rule::in(self::ASSIGNABLE_ROLES)],
        ]);

        if (isset($validated['role'])) {
            if (!in_array($validated['role'], $allowedRoles, true)) {
                abort(403, "You do not have permission to assign the '{$validated['role']}' role.");
            }
            $user->role = UserRole::from($validated['role']);
        }
        if (array_key_exists('name', $validated)) {
            $user->name = $validated['name'];
        }
        $user->save();

        return back()->with('success', 'Staff member updated.');
    }

    public function resetPin(Request $request, User $user)
    {
        Gate::authorize('management');

        $authUser = $request->user();

        // Nobody resets their own PIN. A declined new PIN would reveal someone else's.
        if ($user->id === $authUser->id) {
            abort(403, 'You cannot reset your own PIN. Ask a manager.');
        }

        if (!in_array($user->shop_id, $authUser->getAccessibleShopIds(), true)) {
            abort(403);
        }

        $allowedRoles = $this->assignableRolesFor($authUser->role->value);
        if (!in_array($user->role->value, $allowedRoles, true)) {
            abort(403, 'You cannot reset the PIN of a user at or above your role.');
        }

        if (in_array($user->role->value, ['owner', 'admin'], true)) {
            abort(403, 'This user does not use a PIN.');
        }

        $validated = $request->validate([
            'pin' => ['required', 'digits:4'],
        ]);

        $this->assertPinIsFreeForShop($validated['pin'], $user->shop_id, $user->id);

        $user->update(['pin' => $validated['pin']]);

        Log::info('pin_reset', [
            'by' => $authUser->id,
            'for' => $user->id,
            'shop_id' => $user->shop_id,
        ]);

        return back()->with('success', "PIN reset for {$user->name}.");
    }

    public function sendPasswordReset(Request $request, User $user)
    {
        Gate::authorize('management');

        $authUser = $request->user();

        if (!in_array($user->shop_id, $authUser->getAccessibleShopIds(), true)) {
            abort(403);
        }

        $allowedRoles = $this->assignableRolesFor($authUser->role->value);
        if (!in_array($user->role->value, $allowedRoles, true)) {
            abort(403);
        }

        if (!$user->email) {
            return back()->with('error', 'This staff member has no email address to send to.');
        }

        $status = $this->triggerPasswordResetFor($user);

        if ($status === \Illuminate\Support\Facades\Password::RESET_LINK_SENT) {
            return back()->with('success', "Password reset email sent to {$user->email}.");
        }

        return back()->with('error', __($status));
    }

    public function destroy(Request $request, User $user)
    {
        Gate::authorize('management');

        $authUser = $request->user();

        if (!in_array($user->shop_id, $authUser->getAccessibleShopIds(), true)) {
            abort(403);
        }

        $allowedRoles = $this->assignableRolesFor($authUser->role->value);
        if (!in_array($user->role->value, $allowedRoles, true)) {
            abort(403, 'You do not have permission to delete this staff member.');
        }

        $user->delete();

        return back()->with('success', 'Staff member removed.');
    }
}
