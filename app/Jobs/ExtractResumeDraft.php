<?php

namespace App\Jobs;

use App\Domain\AI\Services\CvExtractionService;
use App\Domain\AI\Services\ResumeExtractionQueue;
use App\Domain\AI\Support\AiFailure;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

final class ExtractResumeDraft implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;
    public int $timeout = 120;
    public bool $failOnTimeout = true;

    public function __construct(public readonly int $memberId, public readonly string $importId, public readonly string $owner) {}

    public function handle(ResumeExtractionQueue $imports, CvExtractionService $extractor): void
    {
        $claim = Cache::lock('pm:resume-import-job:'.$this->importId, 150);
        if (! $claim->get()) return;
        try {
            $state = $imports->read($this->memberId, $this->importId);
            if (($state['status'] ?? null) !== 'queued') return;
            if ($state['start_by'] < now()->timestamp) {
                throw new AiFailure('EXTRACTION_QUEUE_TIMEOUT', 503);
            }
            // Remove the cached input before calling the provider. No CV text is persisted in jobs/failed_jobs.
            $imports->write($this->memberId, $this->importId, ['status' => 'running']);
            // Also protects explicit sync-queue installations with a 30-second PHP default.
            if (PHP_SAPI !== 'cli' && function_exists('set_time_limit')) @set_time_limit($this->timeout + 10);
            $result = $extractor->extractTemplate($state['text'], $this->memberId);
            if ($state['pdf']) $result['warnings'][] = 'PDF extraction reads the first ten pages. Check the original document for any additional pages.';
            $imports->write($this->memberId, $this->importId, ['status' => 'completed', 'result' => $result]);
        } catch (AiFailure $failure) {
            $imports->write($this->memberId, $this->importId, ['status' => 'failed', 'code' => $failure->safeCode, 'http_status' => $failure->httpStatus, 'reference' => $failure->details['request_id'] ?? null]);
        } catch (Throwable $failure) {
            Log::warning('Resume draft extraction job failed.', ['import_id' => $this->importId, 'exception' => $failure::class]);
            $imports->write($this->memberId, $this->importId, ['status' => 'failed', 'code' => 'EXTRACTION_QUEUE_FAILED', 'http_status' => 503]);
        } finally {
            $claim->release();
            $imports->release($this->memberId, $this->owner);
        }
    }

    public function failed(?Throwable $failure): void
    {
        $imports = app(ResumeExtractionQueue::class);
        $state = $imports->read($this->memberId, $this->importId);
        if (in_array($state['status'] ?? null, ['queued', 'running'], true)) {
            $imports->write($this->memberId, $this->importId, ['status' => 'failed', 'code' => 'EXTRACTION_QUEUE_FAILED', 'http_status' => 503]);
        }
        $imports->release($this->memberId, $this->owner);
    }
}
