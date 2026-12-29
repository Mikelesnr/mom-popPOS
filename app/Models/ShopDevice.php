<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ShopDevice extends Model
{
    protected $table = 'shop_devices';
    protected $primaryKey = 'device_id';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'device_id',
        'shop_id',
        'name',
        'user_name',
        'can_print',
        'is_kitchen',
        'is_bar',
        'last_seen_at',
        'last_sync_at',
        'blacklisted_at',
        'blacklisted_by',
    ];

    protected function casts(): array
    {
        return [
            'can_print' => 'boolean',
            'is_kitchen' => 'boolean',
            'is_bar' => 'boolean',
            'last_seen_at' => 'datetime',
            'last_sync_at' => 'datetime',
            'blacklisted_at' => 'datetime',
        ];
    }

    public function isBlacklisted(): bool
    {
        return $this->blacklisted_at !== null;
    }

    public function isOnline(): bool
    {
        return $this->last_seen_at !== null && $this->last_seen_at->gte(now()->subSeconds(30));
    }
}
