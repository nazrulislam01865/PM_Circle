<?php

namespace App\Domain\Careers\Services;

use App\Domain\AI\Services\EditorialImageConnection;
use App\Domain\DailyChallenge\Jobs\GenerateDailyChallengeCover;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Throwable;

/** Durable admission for the existing metered image job. */
final class CareerTrendCoverWorkflow
{
    /** Exclude held duplicate content in both immediate admission and scheduler recovery. */
    public static function eligibleDrafts(): Builder
    {
        return DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')
            ->whereIn('status', ['pending_review', 'approved'])->whereNotNull('payload_encrypted')
            ->whereNull('cover_status')->whereNotExists(fn ($query) => $query->selectRaw('1')
                ->from('ai_requests as r')->whereColumn('r.id', 'ai_editorial_drafts.request_id')
                ->where('r.error_code', 'TREND_REPEATED_CONTENT'));
    }

    public function queue(int $id): bool
    {
        if (! app(CareerTrendSettings::class)->get()['cover_enabled']) return false;
        $query = self::eligibleDrafts()->where('id', $id);
        $row = (clone $query)->first();
        if (! $row || CareerTrendGeneration::qualityHeld($row->trend_quality)) return false;
        if (! app(EditorialImageConnection::class)->ready()) {
            $query->update(['cover_status' => 'failed', 'cover_error_code' => 'IMAGE_PROVIDER_NOT_CONFIGURED', 'updated_at' => now()]);
            return false;
        }
        if (! $query->update(['cover_status' => 'queued', 'cover_error_code' => null, 'cover_request_id' => null, 'updated_at' => now()])) return false;
        DB::afterCommit(fn () => $this->dispatch($id));
        return true;
    }

    public function dispatch(int $id, ?int $articleId = null): void
    {
        try {
            GenerateDailyChallengeCover::dispatch($id, 'trend_draft', publishedTrendId: $articleId)->onQueue(config('pm-ai.editorial_queue'));
        } catch (Throwable $failure) {
            // Leave the durable queued state available for scheduler recovery.
            report(new \RuntimeException('Career Trends cover dispatch failed for draft '.$id.' ('.$failure::class.').'));
        }
    }
}
