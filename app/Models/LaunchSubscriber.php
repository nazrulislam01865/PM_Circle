<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

final class LaunchSubscriber extends Model
{
    protected $fillable = ['full_name', 'profession', 'email'];

    protected function casts(): array
    {
        return ['notified_at' => 'immutable_datetime'];
    }
}
