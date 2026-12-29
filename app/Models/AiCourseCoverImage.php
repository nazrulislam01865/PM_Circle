<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One generated cover of a course draft. Its private file is named after the attempt.
 *
 * @property int $id
 * @property int $draft_id
 * @property string $attempt
 * @property string|null $source_attempt
 * @property string|null $prompt
 * @property string|null $change_request
 * @property int|null $request_id
 * @property \Illuminate\Support\Carbon|null $ready_at
 * @property \Illuminate\Support\Carbon|null $approved_at
 * @property int|null $approved_by
 */
final class AiCourseCoverImage extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['ready_at' => 'datetime', 'approved_at' => 'datetime', 'request_id' => 'integer'];
    }
}
