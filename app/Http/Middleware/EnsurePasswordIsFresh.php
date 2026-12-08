<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class EnsurePasswordIsFresh
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();

        if (!$user || !$user->must_change_password) {
            return $next($request);
        }

        // Allow the change form itself, the POST that saves it, and logout.
        // Everything else redirects to the change form.
        $allowed = [
            'password.change-required',
            'password.change-required.store',
            'logout',
        ];

        if ($request->routeIs(...$allowed)) {
            return $next($request);
        }

        return redirect()->route('password.change-required');
    }
}
