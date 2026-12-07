<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Support\Home\HomepagePresentation;

final class HomePageContent extends Model
{
    protected $fillable = ['key', 'content'];

    protected static function booted(): void
    {
        $invalidateHomepage = static function (self $record): void {
            if ($record->key === 'home' || $record->getOriginal('key') === 'home') {
                $record->getConnection()->afterCommit(fn () => HomepagePresentation::clearCache());
            }
        };
        static::saved($invalidateHomepage);
        static::deleted($invalidateHomepage);
    }

    protected function casts(): array
    {
        return ['content' => 'array'];
    }
}
