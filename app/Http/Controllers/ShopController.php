<?php

namespace App\Http\Controllers;

use App\Models\Shop;
use App\Models\User;
use App\Models\ShotSize;
use App\Enums\ShopType;
use App\Enums\UserRole;
use App\Services\RegionAvailabilityChecker;
use App\Services\ShopPrintSettings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rules\Enum;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use App\Mail\OwnerInvitationMail;
use Illuminate\Support\Facades\Mail;


class ShopController extends Controller
{
    public function store(Request $request)
    {
        $validated = $request->validate([
            'name'          => 'required|string|max:255',
            'shop_type'     => ['required', new Enum(ShopType::class)],
            'latitude'      => 'required|numeric',
            'longitude'     => 'required|numeric',
            'allowed_radius' => 'nullable|integer',
            'size_ml'       => 'nullable|required_if:shop_type,' . ShopType::BAR->value . ',' . ShopType::RESTOBAR->value . '|integer',
        ]);

        if (!RegionAvailabilityChecker::isWithinZimbabwe($validated['latitude'], $validated['longitude'])) {
            return back()
                ->withInput()
                ->withErrors([
                    'latitude' => "Mom & Pop POS is currently only available in Zimbabwe. "
                        . "If you're interested in a version for your country, reach out via WhatsApp or email on the homepage.",
                ]);
        }

        $shop = Shop::create([
            'name'          => $validated['name'],
            'shop_type'     => $validated['shop_type'],
            'latitude'      => $validated['latitude'],
            'longitude'     => $validated['longitude'],
            'allowed_radius' => $validated['allowed_radius'] ?? 100,
        ]);

        // Conditionally create ShotSize for Bar/Restobar
        if (in_array($validated['shop_type'], [ShopType::BAR->value, ShopType::RESTOBAR->value], true)) {
            ShotSize::create([
                'shop_id' => $shop->id,
                'size_ml' => $validated['size_ml'] ?? 25,
            ]);
        }

        $request->user()->shopsOwned()->attach($shop->id);

        return redirect()->back()->with('success', 'Shop created successfully.');
    }

    public function updateShotSize(Request $request, Shop $shop)
    {
        if (!$request->user()->shopsOwned->contains($shop->id)) {
            abort(403);
        }

        $validated = $request->validate(['size_ml' => 'required|integer']);

        ShotSize::updateOrCreate(
            ['shop_id' => $shop->id],
            ['size_ml' => $validated['size_ml']]
        );

        return back()->with('success', 'Shot size updated.');
    }

    /**
     * Shop-wide print behaviour. Authorization lives in routes/shops.php
     * (managers, shop managers and the owner of this shop).
     */
    /**
     * The shop's tax rate, as a percentage. Blank means no tax, and slips then
     * show no tax line. Managers, shop managers and the owner may set it.
     */
    public function updateTax(Request $request, Shop $shop)
    {
        Gate::authorize('management', $shop->id);

        $validated = $request->validate([
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
        ]);

        $shop->update(['tax_rate' => $validated['tax_rate'] ?? null]);
        ShopPrintSettings::forget($shop->id);

        return response()->json(['tax_rate' => $shop->fresh()->tax_rate]);
    }

    public function updatePrintSettings(Request $request, Shop $shop)
    {
        $validated = $request->validate([
            'auto_print_receipts' => ['required', 'boolean'],
        ]);

        $shop->update(['auto_print_receipts' => $validated['auto_print_receipts']]);
        ShopPrintSettings::forget($shop->id);

        return response()->json(ShopPrintSettings::for($shop->id));
    }

    public function getOwnerPortfolio(Request $request)
    {
        /** @var User $user */
        $user = Auth::user();
        $shops = $user->shopsOwned()->get()->values();

        return response()->json([
            'shops'     => $shops,
            'synced_at' => now()->toDateTimeString(),
        ]);
    }

    public function addOwner(Request $request, Shop $shop)
    {
        $authUser = $request->user();
        if (!$authUser->shopsOwned()->where('shops.id', $shop->id)->exists()) {
            abort(403, 'Only an owner of this shop can add another owner.');
        }

        $validated = $request->validate([
            'user_id' => ['nullable', 'uuid', 'exists:users,id', 'required_without:email'],
            'name' => ['nullable', 'string', 'max:255', 'required_without:user_id'],
            'email' => ['nullable', 'lowercase', 'email', 'max:255', 'unique:users', 'required_without:user_id'],
        ]);

        return DB::transaction(function () use ($validated, $shop, $authUser) {
            if (!empty($validated['user_id'])) {
                $user = User::findOrFail($validated['user_id']);
                if ($user->shopsOwned()->where('shops.id', $shop->id)->exists()) {
                    abort(422, 'This person already owns this shop.');
                }
                $tempPassword = null; // existing user keeps their password
            } else {
                $tempPassword = $this->generateTempPassword();

                $user = User::create([
                    'name' => $validated['name'],
                    'email' => $validated['email'],
                    'password' => Hash::make($tempPassword),
                    'role' => UserRole::OWNER,
                    'shop_id' => null,
                    'email_verified_at' => now(),
                    'must_change_password' => true,
                ]);
            }

            $user->shopsOwned()->syncWithoutDetaching([$shop->id]);

            if ($tempPassword) {
                Mail::to($user->email)->send(new OwnerInvitationMail(
                    $user,
                    $shop,
                    $tempPassword,
                    $authUser,
                ));
            }

            return response()->json([
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ], 201);
        });
    }

    private function generateTempPassword(int $length = 16): string
    {
        // No ambiguous characters (0/O, 1/l/I) so it's easy to type from an email.
        $alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
        $out = '';
        $max = strlen($alphabet) - 1;
        for ($i = 0; $i < $length; $i++) {
            $out .= $alphabet[random_int(0, $max)];
        }
        return $out;
    }

    public function removeOwner(Request $request, Shop $shop, User $user)
    {
        $authUser = $request->user();
        if (!$authUser->shopsOwned()->where('shops.id', $shop->id)->exists()) {
            abort(403, 'Only an owner of this shop can remove an owner.');
        }

        if (!$user->shopsOwned()->where('shops.id', $shop->id)->exists()) {
            abort(404, 'This person is not an owner of this shop.');
        }

        // Don't remove the last owner.
        $ownerCount = $shop->owners()->count();
        if ($ownerCount <= 1) {
            abort(422, 'You cannot remove the last owner of a shop. Add another owner first.');
        }

        // Don't let an owner remove themselves.
        if ($user->id === $authUser->id) {
            abort(422, 'You cannot remove yourself as an owner. Ask another owner to do it, or add a second owner first.');
        }

        $user->shopsOwned()->detach($shop->id);

        return response()->noContent();
    }

    public function listOwners(Shop $shop)
    {
        Gate::authorize('management', $shop->id);

        return response()->json(
            $shop->owners()->select('users.id', 'users.name', 'users.email')->get()
        );
    }

    public function ownerCandidates(Request $request, Shop $shop)
    {
        $authUser = $request->user();
        if (!$authUser->shopsOwned()->where('shops.id', $shop->id)->exists()) {
            abort(403);
        }

        $existingOwnerIds = $shop->owners()->pluck('users.id');

        $candidates = User::whereNotIn('id', $existingOwnerIds)
            ->where(function ($q) {
                $q->where('role', UserRole::OWNER)
                    ->orWhereIn('role', [
                        UserRole::SHOP_MANAGER,
                        UserRole::MANAGER,
                        UserRole::CASHIER,
                        UserRole::STAFF,
                        UserRole::BARTENDER,
                        UserRole::WAITER,
                    ]);
            })
            ->select('id', 'name', 'email', 'role')
            ->orderBy('name')
            ->get();

        return response()->json($candidates);
    }
}
