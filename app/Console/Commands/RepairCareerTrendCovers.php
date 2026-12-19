<?php

namespace App\Console\Commands;

use App\Domain\AI\Services\EditorialImageConnection;
use App\Domain\Careers\Services\CareerTrendCoverWorkflow;
use App\Domain\Careers\Services\CareerTrendSettings;
use App\Domain\Trends\TrendCover;
use App\Domain\Trends\TrendReports;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/** Repair historical covers without republishing articles or regenerating their text. */
final class RepairCareerTrendCovers extends Command
{
    protected $signature = 'career-trends:repair-covers {--draft= : Only this published draft ID} {--limit=20 : Maximum published drafts to inspect} {--generate : Permit new metered image requests for missing files}';
    protected $description = 'Restore existing Career Trends covers; optionally queue missing images using the configured connection';

    public function handle(CareerTrendCoverWorkflow $workflow): int
    {
        if (! config('insights.enabled')) {
            $this->error('Insights is switched off (INSIGHTS_ENABLED).');
            return self::FAILURE;
        }
        $limit = max(1, min(100, (int) $this->option('limit')));
        $rows = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')->where('status', 'published')
            ->when($this->option('draft'), fn ($q, $id) => $q->where('id', (int) $id))->orderByDesc('id')->limit($limit)->pluck('id');
        $canGenerate = $this->option('generate') && app(CareerTrendSettings::class)->get()['cover_enabled'] && app(EditorialImageConnection::class)->ready();
        if ($this->option('generate') && ! $canGenerate) {
            $this->error('Enable Career Trends cover images and verify the configured image connection and budget first.');
            return self::FAILURE;
        }
        foreach ($rows as $id) {
            try {
                $result = DB::transaction(function () use ($id, $canGenerate, $workflow): string {
                    $draft = DB::table('ai_editorial_drafts')->where('id', $id)->where('status', 'published')->lockForUpdate()->first();
                    $articleId = TrendCover::publishedArticleId((int) $id);
                    $article = $articleId ? TrendReports::published()->where('id', $articleId)->lockForUpdate()->first() : null;
                    if (! $draft || ! $article) return 'No verified published report association';
                    if (! TrendCover::needsCover($article)) return 'Existing cover retained';
                    if (in_array($draft->cover_status, ['queued', 'running', 'unknown'], true)) return 'Image already active or awaiting reconciliation';
                    $path = $draft->cover_image_path;
                    if ($draft->cover_status === 'ready' && is_string($path) && TrendCover::storedPath('/storage/'.$path) === $path) {
                        $bytes = Storage::disk('public')->exists($path) ? Storage::disk('public')->get($path) : (Storage::disk('local')->exists($path) ? Storage::disk('local')->get($path) : null);
                        $size = is_string($bytes) ? @getimagesizefromstring($bytes) : false;
                        if ($size && ($size['mime'] ?? null) === 'image/webp' && strlen($bytes) <= 8000000) {
                            TrendCover::attach($article, $path, $bytes);
                            return 'Existing generated cover restored (no API request)';
                        }
                    }
                    if (! $canGenerate) return 'Missing image; use --generate to request a new cover';
                    DB::table('ai_editorial_drafts')->where('id', $id)->update(['cover_status' => 'queued', 'cover_error_code' => null, 'cover_request_id' => null, 'cover_image_path' => null, 'updated_at' => now()]);
                    DB::afterCommit(fn () => $workflow->dispatch((int) $id, $articleId));
                    return 'New cover queued';
                }, 3);
                $this->line('Draft #'.$id.': '.$result);
            } catch (\Throwable $failure) {
                $this->warn('Draft #'.$id.': repair could not complete ('.$failure::class.').');
            }
        }
        return self::SUCCESS;
    }
}
