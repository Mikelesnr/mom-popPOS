<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TechnicianErrorPagingTest extends TestCase
{
    use RefreshDatabase;

    public function test_log_errors_are_paged_newest_first(): void
    {
        $path = storage_path('logs/laravel.log');
        $lines = [];
        for ($i = 1; $i <= 25; $i++) {
            $lines[] = sprintf('[2026-12-30 10:%02d:00] local.ERROR: error number %d', $i, $i);
        }
        file_put_contents($path, implode("\n", $lines) . "\n");

        try {
            $tech = User::factory()->create(['role' => UserRole::SYSTEM_TECHNICIAN, 'shop_id' => null]);

            $first = $this->actingAs($tech)->getJson('/technician/overview?errors_page=1')->assertOk();
            $first->assertJsonPath('recent_log_errors.total', 25)
                ->assertJsonPath('recent_log_errors.last_page', 3)
                ->assertJsonPath('recent_log_errors.page', 1)
                ->assertJsonPath('recent_log_errors.data.0.message', 'error number 25')
                ->assertJsonCount(10, 'recent_log_errors.data');

            $last = $this->actingAs($tech)->getJson('/technician/overview?errors_page=3')->assertOk();
            $last->assertJsonPath('recent_log_errors.page', 3)->assertJsonCount(5, 'recent_log_errors.data');
        } finally {
            @unlink($path);
        }
    }
}
