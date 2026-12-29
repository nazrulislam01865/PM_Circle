<?php

namespace App\Domain\Learning\AiCourses\Jobs;

use App\Domain\AI\Services\AiDirectUsage;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiRuntimeSettings;
use App\Domain\AI\Services\EditorialCoverFingerprint;
use App\Domain\AI\Services\EditorialImageConnection;
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\AiHttp;
use App\Domain\Learning\AiCourses\CourseCoverPrompt;
use App\Domain\Learning\AiCourses\CourseCoverSettings;
use App\Domain\Learning\AiCourses\CourseImageStyle;
use App\Domain\Learning\AiCourses\LessonPictures;
use App\Models\AiCourseLesson;
use App\Models\AiCourseLessonPicture;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

/** One paid image call for one lesson picture, on the same connection, model and budget as course covers. */
final class GenerateLessonPicture implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 120;

    public bool $failOnTimeout = true;

    public function __construct(public readonly int $pictureId) {}

    public function handle(AiDirectUsage $meter): void
    {
        if (! AiCourseLessonPicture::query()->whereKey($this->pictureId)->where('status', 'queued')->update(['status' => 'running'])) return;
        $row = AiCourseLessonPicture::query()->findOrFail($this->pictureId);
        $id = $path = null;
        $sent = $settled = false;
        $runtime = new AiRuntimeSettings;
        $slot = EditorialImageConnection::SLOT;
        $feature = AiFeatureCatalog::COURSE_OUTLINE;
        try {
            $lesson = AiCourseLesson::query()->with('draft')->find($row->lesson_id);
            if (! $lesson || ! $lesson->draft || ! collect(LessonPictures::forLesson($lesson))->contains('target', $row->target)) throw new AiFailure('LESSON_CHANGED');
            $config = app(CourseCoverSettings::class)->configuration();
            if (! $config['enabled'] || ! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) throw new AiFailure('FEATURE_DISABLED');
            if (! $config['configured'] || ! $config['credential_id'] || ! $runtime->selectCredential($slot, $config['credential_id'])) throw new AiFailure('IMAGE_PROVIDER_NOT_CONFIGURED');
            [$model, $size] = [$config['model'], $config['size']];
            $price = EditorialImageConnection::price($model);
            $estimate = (float) config('pm-ai.daily_cover_budget_hold_usd');
            if (! $price || ! EditorialImageConnection::priced($model) || $estimate <= 0) throw new AiFailure('IMAGE_PRICE_OR_BUDGET_NOT_APPROVED');
            $key = $runtime->credential($slot);
            $account = $runtime->credentialAccounting($slot);
            if (! $key || ! $account) throw new AiFailure('IMAGE_PROVIDER_NOT_CONFIGURED');
            $style = CourseImageStyle::reference($lesson->draft);
            $edited = $row->change_request !== null ? CourseImageStyle::picture((int) $row->draft_id, $row->target) : null;
            if ($row->change_request !== null && $edited === null) throw new AiFailure('LESSON_CHANGED');
            // The first picture of a course without a cover is its own reference.
            $match = $style !== null && $style['key'] !== $row->target ? $style : null;
            $attached = array_values(array_filter([$edited, $match['bytes'] ?? null]));
            $prompt = $edited !== null ? CourseCoverPrompt::edit($lesson->draft, $row->change_request, $row->description, $size, $match['cover'] ?? null)
                : CourseCoverPrompt::lesson($lesson->draft, $lesson, $row->description, $config['guidance'], $size, $match['cover'] ?? null);
            [$endpoint, $payload] = EditorialImageConnection::request($model, $prompt, $size, $attached, $edited !== null);
            $id = DB::transaction(function () use ($meter, $feature, $model, $price, $estimate, $account, $row): int {
                $id = $meter->begin($feature, $model, $price, $estimate, $account, subjectType: 'course_lesson_image', subjectId: $row->id);
                $row->forceFill(['request_id' => $id])->save();

                return $id;
            }, 3);
            $sent = true;
            $response = AiHttp::client(feature: $feature, operation: 'image', requestId: $id)->withToken($key)
                ->acceptJson()->withoutRedirecting()->connectTimeout(5)->timeout(90)->post(config('pm-ai.endpoint').$endpoint, $payload);
            if (! $response->successful()) {
                if (in_array($response->status(), [400, 401, 402, 403, 404, 422, 429], true)) {
                    $code = EditorialImageConnection::rejection($response, $model, $endpoint);
                    $meter->reject($id, $code);
                    $settled = true;
                    throw new AiFailure($code);
                }
                throw new AiFailure('IMAGE_PROVIDER_STATUS_UNKNOWN');
            }
            [$bytes, $input, $output, $cached, $toolUsage] = EditorialImageConnection::result($model, $response->json() ?? []);
            $error = EditorialImageConnection::validImage($bytes, $size) ? EditorialCoverFingerprint::errorFor($bytes, $id)
                : (EditorialImageConnection::actualSize($bytes) ? 'IMAGE_DIMENSION_MISMATCH' : 'INVALID_COVER_IMAGE');
            $meter->settle($id, $input, $output, $cached, $error, $toolUsage);
            if (! DB::table('ai_requests')->where('id', $id)->where('status', $error === null ? 'completed' : 'failed')->exists()) {
                throw new AiFailure('IMAGE_PROVIDER_STATUS_UNKNOWN');
            }
            $settled = true;
            if ($error !== null) throw new AiFailure($error);
            $filename = Str::random(40).'.webp';
            $path = LessonPictures::directory((int) $row->draft_id).'/'.$filename;
            if (! Storage::disk('local')->put($path, $bytes, 'private')) throw new AiFailure('IMAGE_STORAGE_FAILED');
            DB::transaction(function () use ($row, $filename, $match): void {
                if (! LessonPictures::place($row, $filename)) throw new AiFailure('LESSON_CHANGED');
                $row->forceFill(['status' => 'ready', 'filename' => $filename, 'error_code' => null,
                    ...(\App\Domain\Learning\AiCourses\CourseCoverHistory::available() ? ['style_key' => $match['key'] ?? null] : [])])->save();
            }, 3);
            $path = null; // In use from here on; a replaced picture stays on disk because a saved version may still show it.
        } catch (Throwable $error) {
            $unknown = $id !== null && $sent && ! $settled;
            if ($id !== null && ! $settled) {
                $unknown ? $meter->unknown($id) : $meter->reject($id, 'IMAGE_PROCESSING_FAILED');
            }
            AiCourseLessonPicture::query()->whereKey($row->id)->where('status', 'running')->update(['status' => $unknown ? 'unknown' : 'failed',
                'error_code' => $unknown ? 'IMAGE_PROVIDER_STATUS_UNKNOWN' : ($error instanceof AiFailure ? mb_substr($error->safeCode, 0, 64) : 'IMAGE_PROCESSING_FAILED')]);
        } finally {
            $runtime->clearCredentialSelection($slot);
            if ($path) Storage::disk('local')->delete($path);
        }
    }

    public function failed(?Throwable $error): void
    {
        $row = AiCourseLessonPicture::query()->whereKey($this->pictureId)->whereIn('status', ['queued', 'running'])->first();
        if (! $row) return;
        if ($row->request_id) app(AiDirectUsage::class)->unknown($row->request_id);
        $row->forceFill(['status' => $row->request_id ? 'unknown' : 'failed', 'error_code' => 'IMAGE_JOB_INTERRUPTED'])->save();
    }
}
