<?php

namespace Tests\Unit\Models;

use App\Models\ShopLicense;
use Carbon\Carbon;
use Tests\TestCase;

class ShopLicenseTest extends TestCase
{
    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_valid_license_calculates_expiry_and_remaining_days(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-06-10 12:00:00'));

        $license = new ShopLicense([
            'paid_date' => '2026-06-01',
            'duration_days' => 30,
            'paid_status' => true,
        ]);

        $this->assertSame('2026-07-01', $license->expiresAt()->toDateString());
        $this->assertSame(21, $license->daysRemaining());
        $this->assertTrue($license->isCurrentlyValid());
    }

    public function test_expired_license_is_invalid_even_when_paid_status_is_true(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-07-05 00:00:00'));

        $license = new ShopLicense([
            'paid_date' => '2026-06-01',
            'duration_days' => 30,
            'paid_status' => true,
        ]);

        $this->assertFalse($license->isCurrentlyValid());
        $this->assertLessThan(0, $license->daysRemaining());
    }

    public function test_unpaid_license_is_invalid_even_before_expiry(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-06-05 00:00:00'));

        $license = new ShopLicense([
            'paid_date' => '2026-06-01',
            'duration_days' => 30,
            'paid_status' => false,
        ]);

        $this->assertFalse($license->isCurrentlyValid());
    }
}
