<?php

namespace Tests\Unit\Services;

use App\Services\RegionAvailabilityChecker;
use PHPUnit\Framework\TestCase;

class RegionAvailabilityCheckerTest extends TestCase
{
    public function test_accepts_coordinates_inside_zimbabwe(): void
    {
        // Harare
        $this->assertTrue(RegionAvailabilityChecker::isWithinZimbabwe(-17.8292, 31.0522));
        // Bulawayo
        $this->assertTrue(RegionAvailabilityChecker::isWithinZimbabwe(-20.1500, 28.5833));
        // Mutare
        $this->assertTrue(RegionAvailabilityChecker::isWithinZimbabwe(-18.9707, 32.6709));
    }

    public function test_accepts_exact_bounding_box_edges(): void
    {
        $this->assertTrue(RegionAvailabilityChecker::isWithinZimbabwe(-22.4, 25.2));
        $this->assertTrue(RegionAvailabilityChecker::isWithinZimbabwe(-15.6, 33.1));
    }

    public function test_rejects_coordinates_outside_zimbabwe(): void
    {
        // London
        $this->assertFalse(RegionAvailabilityChecker::isWithinZimbabwe(51.5072, -0.1276));
        // Johannesburg
        $this->assertFalse(RegionAvailabilityChecker::isWithinZimbabwe(-26.2041, 28.0473));
        // Lusaka (north of max lat)
        $this->assertFalse(RegionAvailabilityChecker::isWithinZimbabwe(-15.3875, 28.3228));
        // Just outside each boundary
        $this->assertFalse(RegionAvailabilityChecker::isWithinZimbabwe(-22.41, 30.0));
        $this->assertFalse(RegionAvailabilityChecker::isWithinZimbabwe(-15.59, 30.0));
        $this->assertFalse(RegionAvailabilityChecker::isWithinZimbabwe(-18.0, 25.19));
        $this->assertFalse(RegionAvailabilityChecker::isWithinZimbabwe(-18.0, 33.11));
    }
}
