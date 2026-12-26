<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * @property int $id
 * @property int $max_lessons
 * @property int $max_tokens
 * @property int $retries
 * @property int|null $updated_by
 */
final class AiCourseSettings extends Model
{
    protected $table = 'ai_course_settings';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['cover_enabled' => 'boolean', 'cover_credential_id' => 'integer', 'max_lessons' => 'integer', 'max_tokens' => 'integer', 'retries' => 'integer', 'updated_by' => 'integer'];
    }

    /** The single settings row; recreated with the defaults if it was removed. */
    public static function current(): self
    {
        return self::query()->firstOrCreate(['id' => 1], ['max_lessons' => 20, 'max_tokens' => 24000, 'retries' => 1]);
    }
}
