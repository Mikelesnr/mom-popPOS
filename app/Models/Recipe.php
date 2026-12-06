<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use App\Models\RecipeIngredient;

class Recipe extends Model
{
    use HasUuids;

    protected $fillable = [
        'shop_id',
        'product_id',
        'name',
        'is_active',
        'is_bar',
        'is_kitchen',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'is_bar' => 'boolean',
            'is_kitchen' => 'boolean',
        ];
    }

    public function shop(): BelongsTo
    {
        return $this->belongsTo(Shop::class, 'shop_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id');
    }

    public function ingredients(): HasMany
    {
        return $this->hasMany(RecipeIngredient::class, 'recipe_id');
    }
}
