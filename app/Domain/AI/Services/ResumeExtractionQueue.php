<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use App\Jobs\ExtractResumeDraft;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use Throwable;

/** Short-lived, encrypted draft data; only a member-owned opaque ID reaches the queue. */
final class ResumeExtractionQueue
{
    private const TTL = 600;
    private const START_WINDOW = 240;

    public function start(int $memberId, string $text, bool $pdf): string
    {
        $lock = Cache::lock($this->memberKey($memberId), 420);
        if (! $lock->get()) {
            throw new AiFailure('EXTRACTION_ALREADY_RUNNING', 409);
        }
        $id = (string) Str::uuid();
        try {
            $this->write($memberId, $id, ['status' => 'queued', 'start_by' => now()->timestamp + self::START_WINDOW, 'owner' => $lock->owner(), 'text' => $text, 'pdf' => $pdf]);
            Bus::dispatch((new ExtractResumeDraft($memberId, $id, $lock->owner()))->onQueue(config('pm-ai.resume_extract_queue')));
        } catch (Throwable) {
            Cache::forget($this->key($memberId, $id));
            $lock->release();
            throw new AiFailure('EXTRACTION_QUEUE_UNAVAILABLE', 503);
        }
        // The worker owns the release; the web request never waits on the provider.
        return $id;
    }

    public function read(int $memberId, string $id): ?array
    {
        $value = Cache::get($this->key($memberId, $id));
        return is_string($value) ? json_decode(Crypt::decryptString($value), true, flags: JSON_THROW_ON_ERROR) : null;
    }

    public function write(int $memberId, string $id, array $state): void
    {
        if (! Cache::put($this->key($memberId, $id), Crypt::encryptString(json_encode($state, JSON_THROW_ON_ERROR)), self::TTL)) {
            throw new AiFailure('EXTRACTION_QUEUE_UNAVAILABLE', 503);
        }
    }

    /** An expired, unclaimed job cannot send a paid request. Release its member slot. */
    public function expireQueued(int $memberId, string $id): void
    {
        $claim = Cache::lock('pm:resume-import-job:'.$id, 10);
        if (! $claim->get()) return;
        try {
            $state = $this->read($memberId, $id);
            if (($state['status'] ?? null) === 'queued' && $state['start_by'] < now()->timestamp) {
                $this->write($memberId, $id, ['status' => 'failed', 'code' => 'EXTRACTION_QUEUE_TIMEOUT', 'http_status' => 503]);
                $this->release($memberId, $state['owner']);
            }
        } finally {
            $claim->release();
        }
    }

    public function release(int $memberId, string $owner): void
    {
        Cache::restoreLock($this->memberKey($memberId), $owner)->release();
    }

    private function memberKey(int $memberId): string
    {
        return 'pm:resume-import-active:'.$memberId;
    }

    private function key(int $memberId, string $id): string
    {
        return 'pm:resume-import:'.$memberId.':'.$id;
    }
}
