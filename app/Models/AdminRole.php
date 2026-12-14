<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

final class AdminRole extends Model
{
    protected $fillable = ['name', 'permissions', 'level'];

    protected function casts(): array
    {
        return ['permissions' => 'array', 'level' => 'integer', 'is_system' => 'boolean'];
    }
}
