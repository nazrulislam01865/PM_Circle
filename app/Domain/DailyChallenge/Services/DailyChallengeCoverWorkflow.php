<?php

namespace App\Domain\DailyChallenge\Services;

use App\Domain\AI\Services\EditorialImageConnection;
use App\Domain\AI\Support\AiFailure;
use App\Domain\DailyChallenge\Jobs\GenerateDailyChallengeCover;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/** Explicit image work for approved drafts and previously released challenges. */
final class DailyChallengeCoverWorkflow
{
    public static function enabled(): bool
    {
        return (bool) WorkspaceRules::get(app(DailyChallengeSettings::class)->get())['cover_enabled'];
    }

    public static function publishedSlug(object $draft): ?string
    {
        try {
            $data = json_decode(Crypt::decryptString($draft->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
            return is_string($data['title'] ?? null) ? Str::slug($data['title']).'-'.$draft->id : null;
        } catch (\Throwable) {
            return null;
        }
    }

    public static function targetMatches(object $draft, object $scenario): bool
    {
        return $draft->feature === 'scenario_generate' && $draft->status === 'published'
            && $scenario->daily_slot !== null && in_array($scenario->status, ['published', 'closed'], true)
            && self::publishedSlug($draft) === $scenario->slug;
    }

    /** Reuse a ready private cover, or queue a fresh metered request. Never replay unknown outcomes. */
    public function queue(int $id, ?int $scenarioId = null, bool $retry = false): void
    {
        if (! self::enabled() || ! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) {
            throw new AiFailure('FEATURE_DISABLED', 409);
        }
        $enqueue = DB::transaction(function () use ($id, $scenarioId, $retry): bool {
            $draft = DB::table('ai_editorial_drafts')->where('feature', 'scenario_generate')->where('id', $id)->lockForUpdate()->first();
            if (! $draft || ! $draft->payload_encrypted) throw new AiFailure('INVALID_EDITORIAL_DRAFT', 409);
            if ($scenarioId !== null) {
                $scenario = DB::table('scenarios')->where('id', $scenarioId)->lockForUpdate()->first();
                if (! $scenario || ! self::targetMatches($draft, $scenario)) throw new AiFailure('INVALID_EDITORIAL_DRAFT', 409);
                if ($scenario->cover_image_path) return false;
                if ($draft->cover_status === 'ready' && $draft->cover_image_path) {
                    $bytes = Storage::disk('local')->get($draft->cover_image_path);
                    if (! is_string($bytes) || ! Storage::disk('public')->put($draft->cover_image_path, $bytes)) throw new AiFailure('IMAGE_STORAGE_FAILED', 503);
                    DB::table('scenarios')->where('id', $scenarioId)->whereNull('cover_image_path')->update(['cover_image_path' => $draft->cover_image_path, 'updated_at' => now()]);
                    return false;
                }
            } elseif (! ((str_starts_with($draft->slot_key, 'daily-scenario:') || str_starts_with($draft->slot_key, 'daily-test:') || str_starts_with($draft->slot_key, 'daily-backup:'))
                && $draft->status === 'approved' && $draft->reviewed_by)
                && ! (str_starts_with($draft->slot_key, 'daily-scenario:') && in_array($draft->status, ['scheduled', 'pending_review'], true) && app(DailyChallengeSettings::class)->get()->enabled)) {
                throw new AiFailure('DRAFT_NOT_APPROVED', 409);
            }
            if ($draft->request_id && ! DB::table('ai_requests')->where('id', $draft->request_id)->where('status', 'completed')->exists()) throw new AiFailure('GENERATION_NOT_COMPLETED', 409);
            if (in_array($draft->cover_status, ['queued', 'running', 'ready'], true)) return false;
            if ($draft->cover_status === 'unknown') throw new AiFailure('IMAGE_PROVIDER_STATUS_UNKNOWN', 409);
            if ($draft->cover_status === 'failed' && ! $retry) return false;
            if ($draft->cover_status !== null && $draft->cover_status !== 'failed') throw new AiFailure('COVER_IMAGE_NOT_READY', 409);
            if (! app(EditorialImageConnection::class)->ready()) throw new AiFailure('IMAGE_PROVIDER_NOT_CONFIGURED', 409);
            DB::table('ai_editorial_drafts')->where('id', $id)->update(['cover_status' => 'queued', 'cover_error_code' => null, 'cover_request_id' => null, 'updated_at' => now()]);
            return true;
        }, 3);
        if (! $enqueue) return;
        try {
            GenerateDailyChallengeCover::dispatch($id, 'scenario_generate', true, $scenarioId)->onQueue(config('pm-ai.editorial_queue'));
        } catch (\Throwable) {
            DB::table('ai_editorial_drafts')->where('id', $id)->where('cover_status', 'queued')->update(['cover_status' => 'failed', 'cover_error_code' => 'QUEUE_DELIVERY_FAILED', 'updated_at' => now()]);
            throw new AiFailure('QUEUE_DELIVERY_FAILED', 503);
        }
    }
}
