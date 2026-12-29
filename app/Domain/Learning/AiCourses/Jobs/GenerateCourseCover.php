<?php

namespace App\Domain\Learning\AiCourses\Jobs;

use App\Domain\AI\Services\AiDirectUsage;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiRuntimeSettings;
use App\Domain\AI\Services\EditorialCoverFingerprint;
use App\Domain\AI\Services\EditorialImageConnection;
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\AiHttp;
use App\Domain\Learning\AiCourses\CourseCoverAsset;
use App\Domain\Learning\AiCourses\CourseCoverHistory;
use App\Domain\Learning\AiCourses\CourseCoverPrompt;
use App\Domain\Learning\AiCourses\CourseCoverSettings;
use App\Domain\Learning\AiCourses\CourseCoverWorkflow;
use App\Domain\Learning\AiCourses\CourseStage;
use App\Models\AiCourseCoverImage;
use App\Models\AiCourseDraft;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

/** At most one physical image call per claimed attempt. Only a reviewed release may promote this private file. */
final class GenerateCourseCover implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;
    public int $timeout = 120;
    public bool $failOnTimeout = true;

    public function __construct(public readonly int $draftId, public readonly string $attempt) {}

    private function current()
    {
        return AiCourseDraft::query()->whereKey($this->draftId)->where('cover_attempt', $this->attempt);
    }

    public function handle(AiDirectUsage $meter): void
    {
        if (! $this->current()->where('cover_status', 'queued')->update(['cover_status' => 'running'])) return;
        $id = null;
        $sent = $settled = false;
        $newPath = null;
        $runtime = new AiRuntimeSettings;
        $slot = EditorialImageConnection::SLOT;
        $feature = AiFeatureCatalog::COURSE_OUTLINE;
        try {
            $draft = $this->current()->first();
            if (! $draft || in_array($draft->stage, ['approved', 'published', 'archived'], true)) throw new AiFailure('DRAFT_CHANGED');
            if (CourseStage::progress($draft, through: 3)['maxStep'] < 3) throw new AiFailure('COURSE_COVER_OUTDATED');
            $facts = CourseCoverPrompt::facts($draft);
            $hash = hash('sha256', CourseCoverPrompt::encode($facts));
            if (! hash_equals((string) $draft->cover_source_hash, $hash)) throw new AiFailure('COURSE_COVER_OUTDATED');
            $config = app(CourseCoverSettings::class)->configuration();
            if (! $config['enabled'] || ! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) throw new AiFailure('FEATURE_DISABLED');
            if (! $config['configured'] || ! $config['credential_id'] || ! $runtime->selectCredential($slot, $config['credential_id'])) throw new AiFailure('IMAGE_PROVIDER_NOT_CONFIGURED');
            $model = $config['model'];
            $size = $config['size'];
            $price = EditorialImageConnection::price($model);
            $estimate = (float) config('pm-ai.daily_cover_budget_hold_usd');
            if (! $price || ! EditorialImageConnection::priced($model) || $estimate <= 0) throw new AiFailure('IMAGE_PRICE_OR_BUDGET_NOT_APPROVED');
            $key = $runtime->credential($slot);
            $account = $runtime->credentialAccounting($slot);
            if (! $key || ! $account) throw new AiFailure('IMAGE_PROVIDER_NOT_CONFIGURED');
            $record = CourseCoverHistory::available() ? AiCourseCoverImage::query()->where('attempt', $this->attempt)->first() : null;
            if ($record?->change_request !== null) {
                $source = CourseCoverAsset::bytesAt($draft, CourseCoverHistory::path($this->draftId, (string) $record->source_attempt));
                if ($source === null) throw new AiFailure('COURSE_COVER_OUTDATED');
                [$endpoint, $payload] = EditorialImageConnection::request($model, CourseCoverPrompt::edit($draft, $record->change_request, $facts['cover_direction'] ?? '', $size), $size, [$source], true);
            } else {
                [$endpoint, $payload] = EditorialImageConnection::request($model, CourseCoverPrompt::build($facts, $config['guidance'], $size), $size);
            }
            $id = DB::transaction(function () use ($meter, $feature, $model, $price, $estimate, $account) {
                $locked = $this->current()->where('cover_status', 'running')->lockForUpdate()->first();
                if (! $locked || in_array($locked->stage, ['approved', 'published', 'archived'], true)
                    || ! hash_equals((string) $locked->cover_source_hash, CourseCoverWorkflow::fingerprint($locked))) throw new AiFailure('COURSE_COVER_OUTDATED');
                $id = $meter->begin($feature, $model, $price, $estimate, $account, subjectType: 'course_image', subjectId: $this->draftId);
                $locked->forceFill(['cover_request_id' => $id])->save();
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
            $newPath = 'course-covers/drafts/'.$this->draftId.'/'.$this->attempt.'.webp';
            if (! Storage::disk('local')->put($newPath, $bytes, 'private')) throw new AiFailure('IMAGE_STORAGE_FAILED');
            DB::transaction(function () use ($newPath, $hash, $id): void {
                $locked = $this->current()->where('cover_status', 'running')->lockForUpdate()->first();
                if (! $locked || in_array($locked->stage, ['approved', 'published', 'archived'], true)
                    || ! hash_equals($hash, CourseCoverWorkflow::fingerprint($locked))) throw new AiFailure('COURSE_COVER_OUTDATED');
                $locked->forceFill(['cover_image_path' => $newPath, 'cover_status' => 'ready', 'cover_error_code' => null])->save();
                // The replaced file stays, so a person can go back to it.
                if (CourseCoverHistory::available()) {
                    AiCourseCoverImage::query()->where('attempt', $this->attempt)->update(['ready_at' => now(), 'request_id' => $id]);
                }
            }, 3);
            $newPath = null; // committed; never remove the active file.
        } catch (Throwable $error) {
            $unknown = $id !== null && $sent && ! $settled;
            if ($id !== null && ! $settled) {
                $unknown ? $meter->unknown($id) : $meter->reject($id, 'IMAGE_PROCESSING_FAILED');
            }
            $this->current()->where('cover_status', 'running')->update(['cover_status' => $unknown ? 'unknown' : 'failed',
                'cover_error_code' => $unknown ? 'IMAGE_PROVIDER_STATUS_UNKNOWN' : ($error instanceof AiFailure ? $error->safeCode : 'IMAGE_PROCESSING_FAILED')]);
        } finally {
            $runtime->clearCredentialSelection($slot);
            if ($newPath) Storage::disk('local')->delete($newPath);
        }
    }

    public function failed(?Throwable $error): void
    {
        DB::transaction(function (): void {
            $draft = $this->current()->whereIn('cover_status', ['queued', 'running'])->lockForUpdate()->first();
            if (! $draft) return;
            $uncertain = $draft->cover_request_id !== null;
            if ($uncertain) app(AiDirectUsage::class)->unknown($draft->cover_request_id);
            $draft->forceFill(['cover_status' => $uncertain ? 'unknown' : 'failed', 'cover_error_code' => 'IMAGE_JOB_INTERRUPTED'])->save();
        }, 3);
    }
}
