<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Concerns\ManagesUsers;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Enums\UserRole;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\Rule;

class AdminUserController extends Controller
{
    use ManagesUsers;

    /**
     * Platform-only roles. Tenant roles (owner and below) are managed by
     * StaffController — admins never create or edit tenant users.
     */
    private const PLATFORM_ROLES = [
        'system_staff',
        'system_technician',
        'system_accountant',
        'system_admin',
    ];

    /**
     * Which roles the authenticated admin may create. Non-root admins cannot
     * create another system admin.
     */
    private function assignableRolesFor(User $authUser): array
    {
        $all = [
            'system_staff',
            'system_technician',
            'system_accountant',
        ];
        if ($authUser->isRootAdmin()) {
            $all[] = 'system_admin';
        }
        return $all;
    }

    public function index(Request $request)
    {
        Gate::authorize('system-admin');

        $me = $request->user();
        $rootEmail = config('services.admin.email');

        $query = User::whereIn('role', [
            UserRole::SYSTEM_ADMIN,
            UserRole::SYSTEM_STAFF,
            UserRole::SYSTEM_TECHNICIAN,
            UserRole::SYSTEM_ACCOUNTANT,
        ]);

        // Non-root admins cannot see the root admin.
        if (!$me->isRootAdmin() && $rootEmail) {
            $query->whereRaw('LOWER(email) <> ?', [strtolower($rootEmail)]);
        }

        $users = $query->orderBy('name')->get()->map(fn(User $u) => [
            'id' => $u->id,
            'name' => $u->name,
            'email' => $u->email,
            'role' => $u->role->value,
            'is_root' => $u->isRootAdmin(),
            'is_self' => $u->id === $me->id,
            'created_at' => optional($u->created_at)->toIso8601String(),
        ]);

        return response()->json($users);
    }

    public function store(Request $request)
    {
        Gate::authorize('system-admin');

        $me = $request->user();
        $request->validate([
            'role' => ['required', Rule::in(self::PLATFORM_ROLES)],
        ]);

        if (!in_array($request->role, $this->assignableRolesFor($me), true)) {
            abort(403, 'You do not have permission to create that role.');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'lowercase', 'email', 'max:255', Rule::unique('users')],
        ]);

        // The admin never sees or chooses the password. A temporary one is emailed,
        // and the user must set their own before they can use the system.
        $temporary = \Illuminate\Support\Str::password(14);

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => Hash::make($temporary),
            'role' => UserRole::from($request->role),
            'shop_id' => null,
            'email_verified_at' => now(),
            'must_change_password' => true,
        ]);

        \Illuminate\Support\Facades\Mail::raw(
            "Hello {$user->name},\n\nA Mom & Pop POS staff account has been created for you.\n\n"
            . "Sign in at " . url('/login') . " with:\nEmail: {$user->email}\nTemporary password: {$temporary}\n\n"
            . "You will be asked to choose your own password when you first sign in. "
            . "If you forget it later, use Forgot password on the sign-in page.",
            fn ($m) => $m->to($user->email)->subject('Your Mom & Pop POS account'),
        );

        return response()->json([
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role->value,
            'is_root' => $user->isRootAdmin(),
        ], 201);
    }

    public function update(Request $request, User $user)
    {
        Gate::authorize('system-admin');

        $me = $request->user();

        if (!in_array($user->role->value, self::PLATFORM_ROLES, true)) {
            abort(404, 'Not a platform user.');
        }

        if ($user->isRootAdmin() && !$me->isRootAdmin()) {
            abort(403, 'You cannot modify the root administrator.');
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'role' => ['sometimes', Rule::in(self::PLATFORM_ROLES)],
            'password' => ['sometimes', 'confirmed', \Illuminate\Validation\Rules\Password::defaults()],
        ]);

        if (array_key_exists('role', $validated)) {
            // Nobody can demote the root admin.
            if ($user->isRootAdmin() && $validated['role'] !== 'system_admin') {
                abort(403, 'The root administrator cannot be demoted.');
            }
            // Only the root admin can promote to system_admin.
            if ($validated['role'] === 'system_admin' && !$me->isRootAdmin()) {
                abort(403, 'Only the root administrator can promote to system administrator.');
            }
            $user->role = UserRole::from($validated['role']);
        }
        if (array_key_exists('name', $validated)) {
            $user->name = $validated['name'];
        }
        if (!empty($validated['password'])) {
            $user->password = Hash::make($validated['password']);
        }
        $user->save();

        return response()->json([
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role->value,
            'is_root' => $user->isRootAdmin(),
        ]);
    }

    public function sendPasswordReset(Request $request, User $user)
    {
        Gate::authorize('system-admin');

        $me = $request->user();

        if ($user->isRootAdmin() && !$me->isRootAdmin()) {
            abort(403, 'You cannot trigger a password reset for the root administrator.');
        }

        $status = $this->triggerPasswordResetFor($user);

        return response()->json([
            'ok' => $status === Password::RESET_LINK_SENT,
            'message' => $status === Password::RESET_LINK_SENT
                ? "Reset email sent to {$user->email}."
                : __($status),
        ]);
    }

    public function destroy(Request $request, User $user)
    {
        Gate::authorize('system-admin');

        $me = $request->user();

        if ($user->id === $me->id) {
            abort(422, 'You cannot remove your own account.');
        }

        if ($user->isRootAdmin()) {
            abort(403, 'The root administrator cannot be deleted.');
        }

        if ($user->id === $me->id) {
            abort(403, 'You cannot delete your own account.');
        }

        if (!in_array($user->role->value, self::PLATFORM_ROLES, true)) {
            abort(404, 'Not a platform user.');
        }

        // Non-root admins cannot delete another admin.
        if ($user->role === UserRole::SYSTEM_ADMIN && !$me->isRootAdmin()) {
            abort(403, 'Only the root administrator can delete another system administrator.');
        }

        $user->delete();

        return response()->noContent();
    }
}
