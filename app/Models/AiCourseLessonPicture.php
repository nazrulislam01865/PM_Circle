<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * One picture request for a lesson. A saved picture is placed in the lesson text by its private file name.
 *
 * @property int $id
 * @property int $draft_id
 * @property int $lesson_id
 * @property string $attempt
 * @property string $target
 * @property string $description
 * @property string $status
 * @property string|null $error_code
 * @property int|null $request_id
 * @property string|null $filename
 * @property string|null $slot shared by every version of one picture
 * @property string|null $change_request
 * @property string|null $style_key
 */
final class AiCourseLessonPicture extends Model
{
    protected $guarded = ['id'];
}
