<?php

namespace App\Policies;

use App\Models\Recipe;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

/**
 * Recipe CRUD is manager-level, mirroring CategoryPolicy and the
 * 'management' gate used by categories, staff and expenses.
 */
class RecipePolicy
{
    public function viewAny(User $user): bool
    {
        return Gate::forUser($user)->allows('management');
    }

    public function create(User $user): bool
    {
        return Gate::forUser($user)->allows('management');
    }

    public function update(User $user, Recipe $recipe): bool
    {
        return Gate::forUser($user)->allows('management', $recipe->shop_id);
    }

    public function delete(User $user, Recipe $recipe): bool
    {
        return Gate::forUser($user)->allows('management', $recipe->shop_id);
    }
}
