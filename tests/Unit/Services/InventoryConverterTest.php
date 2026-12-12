<?php

namespace Tests\Unit\Services;

use App\Services\InventoryConverter;
use PHPUnit\Framework\TestCase;

class InventoryConverterTest extends TestCase
{
    public function test_converts_bottle_volume_to_whole_shots(): void
    {
        $converter = new InventoryConverter();

        $this->assertSame(30, $converter->convertToShots(750, 25));
        $this->assertSame(25, $converter->convertToShots(750, 30));
        $this->assertSame(40, $converter->convertToShots(1000, 25));
    }

    public function test_floors_partial_remainder_shots(): void
    {
        $converter = new InventoryConverter();

        $this->assertSame(23, $converter->convertToShots(700, 30));
        $this->assertSame(1, $converter->convertToShots(49, 25));
    }

    public function test_returns_zero_when_shot_size_is_non_positive_or_bottle_too_small(): void
    {
        $converter = new InventoryConverter();

        $this->assertSame(0, $converter->convertToShots(750, 0));
        $this->assertSame(0, $converter->convertToShots(750, -25));
        $this->assertSame(0, $converter->convertToShots(20, 25));
        $this->assertSame(0, $converter->convertToShots(0, 25));
    }
}
