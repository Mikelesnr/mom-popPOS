<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AdminLicenseEvent extends Model
{
    use HasUuids;

    protected $fillable = [
        'shop_id',
        'admin_user_id',
        'action',
        'days',
        'previous_status',
        'new_status',
        'previous_expires_at',
        'new_expires_at',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'previous_expires_at' => 'date',
            'new_expires_at' => 'date',
            'days' => 'integer',
        ];
    }

    public function shop(): BelongsTo
    {
        return $this->belongsTo(Shop::class);
    }

    public function admin(): BelongsTo
    {
        return $this->belongsTo(User::class, 'admin_user_id');
    }
}
