<?php

namespace App\Domain\AI\Services;

use App\Domain\AI\Support\AiFailure;
use App\Models\User;
use App\Domain\DailyChallenge\Services\DailyChallengeSettings;
use App\Domain\DailyChallenge\Services\KeywordCooldown;
use App\Domain\DailyChallenge\Services\WorkspaceRules;
use App\Domain\DailyChallenge\Services\DailyChallengeGenerationBrief;
use App\Domain\DailyChallenge\Services\GenerationTemplate;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** AI drafts remain private until staff publication or the explicitly enabled daily auto-publish policy. */
final class AiEditorialService
{
    public function __construct(private readonly AiGateway $gateway,
        private readonly AiAdminAccess $access) {}

    public function createScenarioSlot(string $date): object
    {
        if (! config('pm-ai.editorial_enabled')) {
            throw new AiFailure('FEATURE_DISABLED', 503);
        }
        $localDate = Carbon::createFromFormat('!Y-m-d', $date, 'Asia/Dhaka');
        if (! $localDate || $localDate->format('Y-m-d') !== $date) {
            throw new AiFailure('INVALID_PUBLICATION_DATE', 422);
        }
        $slot = 'daily-scenario:'.$date;
        $settings = app(DailyChallengeSettings::class)->get();
        if (! \App\Domain\DailyChallenge\Services\WorkspaceRules::eligibleDay($settings, $date) && ! DB::table('ai_editorial_drafts')->where('feature','scenario_generate')->where('slot_key',$slot)->exists()) throw new AiFailure('INELIGIBLE_PUBLICATION_DAY', 422);
        $time = $settings->publish_time;
        [$hour, $minute] = array_map('intval', explode(':', $time));
        $publishAt = $localDate->setTime($hour, $minute)->utc();
        DB::table('ai_editorial_drafts')->insertOrIgnore([
            'feature' => 'scenario_generate', 'slot_key' => $slot,
            'status' => 'queued', 'publication_at' => $publishAt,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        return DB::table('ai_editorial_drafts')->where('feature', 'scenario_generate')
            ->where('slot_key', $slot)->first();
    }

    /** Never replay an ambiguous provider request or remove settled request history. */
    public const SCENARIO_RETRYABLE_ERRORS = [
        'MODERATION_UNAVAILABLE', 'MODERATION_AUTH_FAILED', 'MODERATION_PERMISSION_DENIED',
        'MODERATION_RATE_LIMITED', 'PROVIDER_NOT_CONFIGURED', 'PROVIDER_AUTH_FAILED',
        'PROVIDER_PERMISSION_DENIED', 'PROVIDER_RATE_LIMITED', 'PROVIDER_QUOTA_EXHAUSTED',
        'PROVIDER_UNAVAILABLE', 'PROVIDER_REJECTED', 'QUEUE_DELIVERY_FAILED',
        'INVALID_AI_RESPONSE', 'INCOMPLETE_AI_RESPONSE',
    ];

    /** Manual recovery is bounded and only permitted after a definitive failure. */
    public static function manualRetryable(?string $code): bool
    {
        $parts = explode(':', (string) $code, 2);
        return in_array($parts[0], self::SCENARIO_RETRYABLE_ERRORS, true)
            || in_array($parts[0], ['PROVIDER_MODEL_NOT_FOUND','PROVIDER_RESOURCE_NOT_FOUND','MODEL_PRICE_NOT_APPROVED','MODEL_NOT_CONFIGURED','MODERATION_NOT_CONFIGURED','OUTPUT_TRUNCATED','CONTENT_REJECTED'], true)
            || isset(\App\Domain\DailyChallenge\Services\CorrectiveGeneration::DIRECTIONS[$parts[0]]);
    }

    public static function automaticallyRetryable(?string $code): bool
    {
        return in_array($code, self::SCENARIO_RETRYABLE_ERRORS, true)
            && ! in_array($code, ['PROVIDER_NOT_CONFIGURED', 'PROVIDER_AUTH_FAILED', 'PROVIDER_PERMISSION_DENIED',
                'PROVIDER_QUOTA_EXHAUSTED', 'MODERATION_AUTH_FAILED', 'MODERATION_PERMISSION_DENIED'], true);
    }

    public static function retryAt(object $request, int $attempts, ?int $retryDelaySeconds = null): Carbon
    {
        $baseDelay = $retryDelaySeconds ?? 1800; // default 30 minutes in seconds
        $delay = $attempts >= 3 ? $baseDelay * 6 : $baseDelay;
        return Carbon::parse($request->completed_at ?? $request->updated_at, 'UTC')->addSeconds((int) $delay);
    }

    public function queueScenarioSlot(string $date, ?string $exactTitle = null, bool $manual = false, ?int $actorId = null, bool $archiveRecovery = false): array
    {
        return DB::transaction(function () use ($date, $exactTitle, $manual, $actorId, $archiveRecovery): array {
            DB::table('daily_challenge_settings')->where('id', 1)->lockForUpdate()->firstOrFail();
            if ($date < now('Asia/Dhaka')->toDateString() && ! ($manual && $archiveRecovery)) {
                throw new AiFailure('PAST_PUBLICATION_DATE', 422);
            }
            if (DB::table('scenarios')->where('daily_slot', $date)->exists()) {
                return ['status' => 'published'];
            }
            if ($archiveRecovery && (! $manual || ! $actorId || ! DB::table('ai_editorial_drafts')
                ->where('feature', 'scenario_generate')->where('slot_key', 'daily-scenario:'.$date)
                ->where('status', 'failed')->exists())) {
                throw new AiFailure('ARCHIVE_RECOVERY_NOT_ELIGIBLE', 422);
            }
            $draft = $this->createScenarioSlot($date);
            $draft = DB::table('ai_editorial_drafts')->where('id', $draft->id)->lockForUpdate()->first();
            $expired = $date < now('Asia/Dhaka')->toDateString() || ($draft->publication_at && Carbon::parse($draft->publication_at)
                ->addHours((int) app(DailyChallengeSettings::class)->get()->expiry_hours)->lessThanOrEqualTo(now()));
            if ($archiveRecovery && ! $expired) throw new AiFailure('ARCHIVE_RECOVERY_NOT_ELIGIBLE', 422);
            if (! $draft->publication_at || ($expired && ! ($manual && $archiveRecovery && $draft->status === 'failed'))) {
                throw new AiFailure('PUBLICATION_WINDOW_CLOSED', 422);
            }
            if (! in_array($draft->status, ['queued', 'failed'], true) || ($draft->request_id !== null && $draft->status !== 'failed')) {
                if ($manual && $draft->status === 'queued' && $draft->request_id !== null
                    && DB::table('ai_requests')->where('id', $draft->request_id)->value('status') === 'provider_status_unknown') {
                    return ['draft_id' => $draft->id, 'status' => 'queued', 'blocked' => 'RECONCILIATION_OR_REVIEW_REQUIRED'];
                }
                return ['draft_id' => $draft->id, 'status' => $draft->status];
            }
            if ($draft->status === 'failed') {
                $requests = DB::table('ai_requests')->where('feature_code', 'scenario_generate')
                    ->where('subject_type', 'editorial_draft')->where('subject_id', $draft->id);
                $last = (clone $requests)->orderByDesc('id')->first(['id', 'status', 'error_code', 'updated_at', 'completed_at']);
                if (! $last || (int) $last->id !== (int) $draft->request_id || $last->status !== 'failed'
                    || ! ($manual ? self::manualRetryable($last->error_code) : self::automaticallyRetryable($last->error_code))
                    || (clone $requests)->whereNotIn('status', ['failed', 'cancelled'])->exists()) {
                    return ['draft_id' => $draft->id, 'status' => 'failed', 'blocked' => 'RECONCILIATION_OR_REVIEW_REQUIRED'];
                }
                $attempts = max((int) $draft->generation_attempts, (clone $requests)->count());
                if ($attempts >= 6) {
                    return ['draft_id' => $draft->id, 'status' => 'failed', 'retry_limit_reached' => true];
                }
                $policySettings = app(DailyChallengeSettings::class)->get();
                if (! $manual && ($policySettings->generate_time || ! empty($policySettings->workspace_rules)) && $attempts >= 1 + (int) \App\Domain\DailyChallenge\Services\WorkspaceRules::get($policySettings)['retries']) {
                    return ['draft_id' => $draft->id, 'status' => 'failed', 'retry_limit_reached' => true];
                }
                // Three additional recovery attempts, spaced farther apart after the original cap.
                if (! $archiveRecovery && self::retryAt($last, $attempts)->isFuture()) {
                    return ['draft_id' => $draft->id, 'status' => 'failed', 'retry_waiting' => true];
                }
                DB::table('ai_editorial_drafts')->where('id', $draft->id)->update([
                    'request_id' => null, 'status' => 'queued', 'payload_encrypted' => null,
                    'reviewed_by' => null, 'generation_attempts' => $attempts, 'updated_at' => now(),
                ]);
                $this->access->audit($actorId, 'daily_challenge.draft.retry', 'ai_editorial_drafts',
                    $draft->id, ['last_request_id' => $last->id, 'error_code' => $last->error_code],
                    ['attempt' => $attempts + 1], $manual ? 'Administrator requested retry' : 'Scheduled bounded recovery');
            }
            if ($archiveRecovery && $expired) {
                DB::table('ai_editorial_drafts')->where('id', $draft->id)->update(['archive_recovery' => true]);
            }
            // Missing moderation configuration is an admission error, not a paid retry.
            $localSmokeTest = app()->environment('local') && config('pm-ai.daily_challenge_skip_generation_moderation', false);
            if (! $localSmokeTest && ! filled(app(AiFeatureRouting::class)->dailyChallengeModerationSecret())) {
                throw new AiFailure('MODERATION_NOT_CONFIGURED', 503);
            }
            DB::table('ai_editorial_drafts')->where('id', $draft->id)->increment('generation_attempts');
            $brief = app(DailyChallengeGenerationBrief::class)->forDate($date, $exactTitle, false, (int) $draft->id);
            $response = $this->gateway->submitEditorial('scenario_generate', $draft->id, [
                'local_publication_date' => $date,
                ...app(EditorialHistory::class)->scenarios(),
                'topic' => 'Project management challenges; realistic and educational',
                'editorial_brief' => $brief,
            ]);
            return ['draft_id' => $draft->id, 'request' => $response];
        });
    }

    public function createTrendDraft(array $sourceIds, string $slot, ?string $brief = null, ?\DateTimeInterface $publication = null, ?array $researchSettings = null, bool $manualRetry = false, ?array $manualSettings = null): array
    {
        if (! config('insights.enabled') || ! config('pm-ai.editorial_enabled')) {
            throw new AiFailure('FEATURE_DISABLED', 503);
        }
        $sources = DB::table('trend_sources')->whereIn('id', $sourceIds)
            ->whereIn('rights_status', $researchSettings !== null ? ['verified','research'] : ['verified'])->get();
        if ($sources->count() !== count(array_unique($sourceIds)) || $sources->isEmpty()) {
            throw new AiFailure('UNVERIFIED_SOURCES', 422);
        }
        $settings = \App\Domain\Careers\Services\CareerTrendSettings::normalize($researchSettings ?? $manualSettings ?? app(\App\Domain\Careers\Services\CareerTrendSettings::class)->get());
        $keywords = \App\Domain\Careers\Services\CareerTrendSettings::keywords($settings);
        if (isset($settings['rotation_topic'])) $keywords = [$settings['rotation_topic']];
        if ($sources->contains(fn ($source) => ! \App\Domain\Careers\Services\CareerTrendResearch::eligibleStoredSource($source, $settings))) throw new AiFailure('UNVERIFIED_SOURCES', 422);
        if ($sources->count() < (int) $settings['minimum_sources']) throw new AiFailure('INSUFFICIENT_SOURCES', 422);
        if ($sources->count() > (int) $settings['max_sources']) throw new AiFailure('UNVERIFIED_SOURCES', 422);
        return DB::transaction(function () use ($slot, $sources, $settings, $keywords, $brief, $publication, $researchSettings, $manualRetry): array {
            DB::table('ai_editorial_drafts')->insertOrIgnore([
                'feature' => 'trend_draft', 'slot_key' => $slot,
                ...(isset($settings['rotation_topic']) ? ['trend_topic_key' => \App\Domain\Careers\Services\CareerTrendTopicRotation::key($settings['rotation_topic'])] : []),
                'source_refs_json' => json_encode($sources->pluck('id')->all()),
                'publication_at' => $publication ? Carbon::instance($publication)->utc() : null,
                'status' => 'queued', 'created_at' => now(), 'updated_at' => now(),
            ]);
            $draft = DB::table('ai_editorial_drafts')->where('feature', 'trend_draft')
                ->where('slot_key', $slot)->lockForUpdate()->first();
            if ($draft->request_id !== null || $draft->status !== 'queued') {
                return ['draft_id' => $draft->id, 'status' => $draft->status];
            }
            $context = $sources->map(function ($s) {
                $excerpt = mb_substr(Crypt::decryptString($s->excerpt_encrypted), 0, 2200);
                return [
                    'id' => 'S'.$s->id, 'url' => $s->canonical_url, 'publisher' => $s->publisher, 'published_at' => $s->published_at,
                    'published_date' => substr((string) $s->published_at, 0, 10),
                    'evidence_type' => $s->rights_status, 'search_index_page_date' => $s->research_page_date ?? null,
                    'title' => $s->rights_status === 'research' && str_contains($excerpt, "\n") ? explode("\n", $excerpt, 2)[0] : null,
                    'excerpt' => $excerpt,
                ];
            })->all();
            return ['draft_id' => $draft->id,
                'request' => $this->gateway->submitEditorial('trend_draft', $draft->id,
                    [
                        'verified_sources' => $context, 'report_settings' => \App\Domain\Careers\Services\CareerTrendSettings::generationSettings($settings),
                        'editorial_keywords' => $keywords, 'editorial_brief' => $brief, 'automatic_research' => $researchSettings !== null, 'trend_manual_retry' => $manualRetry,
                        'week_start' => ($publication ? Carbon::instance($publication) : now($settings['timezone']))->startOfWeek()->toDateString(),
                        'research_date' => now($settings['timezone'])->toDateString(), 'research_at' => now($settings['timezone'])->toIso8601String(),
                        'publication_date' => $publication?->format('Y-m-d') ?? now($settings['timezone'])->toDateString(),
                        ...app(EditorialHistory::class)->trends((int) ($settings['history_days'] ?? 30)),
                        'instruction' => 'Use only supplied eligible evidence excerpts. Follow the pinned rotation topic and reading depth; use the saved editorial guidance. Respect language, audience and structure. Do not invent facts or sources.',
                    ])];
        });
    }

    /** Do not approve/release a repeated report; the original draft remains editable. */
    private function assertTrendDistinct(object $draft, array $content): void
    {
        $settings = app(\App\Domain\Careers\Services\CareerTrendSettings::class)->get();
        // Also honor the pinned policy when the generation was already flagged for duplication.
        $flagged = $draft->request_id && DB::table('ai_requests')->where('id', $draft->request_id)->value('error_code') === 'TREND_REPEATED_CONTENT';
        if ($settings['unique_titles'] || $flagged) {
            $matches = app(EditorialHistory::class)->trendDuplicates($content, (int) $settings['history_days'], (int) $draft->id, true, (int) $settings['similarity_threshold']);
            if ($matches) throw new AiFailure('TREND_REPEATED_CONTENT', 422, details: ['duplicate_fields' => $matches]);
        }
    }

    /** Approval does not publish; two separate privileged actions are audited. */
    public function edit(User $actor, int $id, array $content, string $reason, bool $manualReview = false): void
    {
        $this->access->authorize($actor, 'ai.manage_editorial');
        DB::transaction(function () use ($actor, $id, $content, $reason, $manualReview): void {
            if (DB::table('ai_editorial_drafts')->where('id', $id)->where('feature', 'scenario_generate')->exists()) {
                DB::table('daily_challenge_settings')->where('id', 1)->lockForUpdate()->first();
            }
            $draft = DB::table('ai_editorial_drafts')->where('id', $id)->lockForUpdate()->first();
            if (! $draft || ! in_array($draft->status, ['pending_review', 'scheduled', 'approved'], true)) {
                throw new AiFailure('DRAFT_NOT_REVIEWABLE', 409);
            }
            $validated = app(AiFeatureCatalog::class)->validate($draft->feature, $draft->feature === 'trend_draft' ? array_diff_key($content, ['article_meta' => true]) : $content, null, $draft->feature === 'trend_draft' ? 1 : 2);
            $previous = null;
            if ($draft->feature === 'trend_draft') {
                if (! $draft->payload_encrypted) throw new AiFailure('DRAFT_NOT_REVIEWABLE', 409);
                $previous = json_decode(Crypt::decryptString($draft->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
                $validated = \App\Domain\Careers\Services\CareerTrendArticleTemplate::revise($validated, $previous);
            }
            if ($draft->feature === 'scenario_generate') {
                $settings = app(DailyChallengeSettings::class)->get();
                $rules = WorkspaceRules::get($settings);
                if (! $manualReview) KeywordCooldown::assertAvailable($validated, KeywordCooldown::date($draft), $rules, (int) $id);
                if (WorkspaceRules::active($settings) || str_starts_with($draft->slot_key, 'daily-test:')) {
                    $issues = \App\Domain\DailyChallenge\Services\GenerationTemplate::mandatoryIssues($validated, $rules);
                    if ($issues) throw new AiFailure($issues[0], 422);
                }
            }
            if ($draft->feature === 'trend_draft') {
                $sources = DB::table('trend_sources')->whereIn('id',
                    json_decode($draft->source_refs_json, true) ?: [])->whereIn('rights_status', ['verified','research'])->pluck('canonical_url')->all();
                if (empty($validated['source_urls']) || array_diff($validated['source_urls'], $sources)) {
                    throw new AiFailure('UNVERIFIED_SOURCES', 422);
                }
            }
            $version = (int) DB::table('ai_editorial_draft_versions')->where('draft_id', $id)
                ->max('version') + 1;
            $resetCover = [];
            if ($draft->feature === 'scenario_generate' && in_array($draft->cover_status, ['queued', 'running', 'unknown'], true)) throw new AiFailure('COVER_GENERATION_IN_PROGRESS', 409);
            if (in_array($draft->feature, ['scenario_generate', 'trend_draft'], true) && $draft->payload_encrypted) {
                $prior = $previous ?? json_decode(Crypt::decryptString($draft->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
                $changedCoverContext = $draft->feature === 'trend_draft'
                    ? (($prior['title'] ?? null) !== $validated['title'] || ($prior['summary'] ?? null) !== $validated['summary'])
                    : (($prior['title'] ?? null) !== $validated['title'] || ($prior['focus'] ?? null) !== $validated['focus'] || ($prior['situation'] ?? null) !== $validated['situation']);
                if ($changedCoverContext && in_array($draft->cover_status, ['running', 'unknown'], true)) throw new AiFailure('COVER_GENERATION_IN_PROGRESS', 409);
                if ($changedCoverContext) $resetCover = ['cover_image_path' => null, 'cover_status' => ($validated['article_meta']['coverEnabled'] ?? true) ? null : 'skipped', 'cover_error_code' => null, 'cover_request_id' => null];
            }
            $encrypted = Crypt::encryptString(json_encode($validated, JSON_THROW_ON_ERROR));
            DB::table('ai_editorial_draft_versions')->insert([
                'draft_id' => $id, 'version' => $version,
                'payload_encrypted' => $encrypted, 'editor_id' => $actor->id,
                'reason' => $reason, 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('ai_editorial_drafts')->where('id', $id)->update([
                ...$resetCover, ...($draft->feature === 'trend_draft' && ! \App\Domain\Careers\Services\CareerTrendGeneration::qualityHeld($draft->trend_quality) ? ['trend_quality'=>null] : []), 'payload_encrypted' => $encrypted, 'reviewed_by' => null,
                'status' => 'pending_review', 'updated_at' => now(),
            ]);
            if ($draft->feature === 'trend_draft' && $draft->request_id) {
                $trendSettings = app(\App\Domain\Careers\Services\CareerTrendSettings::class)->get();
                if (! app(EditorialHistory::class)->trendDuplicates($validated, (int) $trendSettings['history_days'], (int) $id, false, (int) $trendSettings['similarity_threshold'])) {
                    DB::table('ai_requests')->where('id', $draft->request_id)->where('status', 'completed')->where('error_code', 'TREND_REPEATED_CONTENT')->update(['error_code' => null]);
                }
            }
            $this->access->audit($actor->id, 'editorial.edit', 'ai_editorial_drafts',
                $id, ['version' => $version - 1], ['version' => $version], $reason);
            if ($draft->feature === 'trend_draft' && ($resetCover || $draft->cover_status === null)) {
                DB::afterCommit(function () use ($id): void {
                    try { app(\App\Domain\Careers\Services\CareerTrendCoverWorkflow::class)->queue($id); }
                    catch (\Throwable $failure) { report(new \RuntimeException('Career Trend cover admission failed for draft '.$id.' ('.$failure::class.').')); }
                });
            }
        }, 3);
    }

    public function approve(User $actor, int $id, string $reason, bool $allowPrivateTestReview = false, ?\DateTimeInterface $trendPublication = null, bool $releaseImmediately = false): void
    {
        $this->access->authorize($actor, 'ai.manage_editorial');
        DB::transaction(function () use ($actor, $id, $reason, $allowPrivateTestReview, $trendPublication, $releaseImmediately): void {
            if (DB::table('ai_editorial_drafts')->where('id', $id)->where('feature', 'trend_draft')->exists()) {
                if (! config('insights.enabled')) throw new AiFailure('FEATURE_DISABLED', 503);
                DB::table('career_trend_settings')->where('id', 1)->lockForUpdate()->first();
            }
            if (DB::table('ai_editorial_drafts')->where('id', $id)->where('feature', 'scenario_generate')->exists()) {
                DB::table('daily_challenge_settings')->where('id', 1)->lockForUpdate()->first();
            }
            $draft = DB::table('ai_editorial_drafts')->where('id', $id)->lockForUpdate()->first();
            if (! $draft || ! in_array($draft->status, ['pending_review', 'scheduled', 'approved'], true) || ! $draft->payload_encrypted) {
                throw new AiFailure('DRAFT_NOT_REVIEWABLE', 409);
            }
            if ($draft->feature === 'scenario_generate' && str_starts_with($draft->slot_key, 'daily-test:') && ! $allowPrivateTestReview) throw new AiFailure('DRAFT_NOT_SCHEDULED', 409);
            $data = json_decode(Crypt::decryptString($draft->payload_encrypted), true);
            if (! is_array($data)) {
                throw new AiFailure('INVALID_EDITORIAL_DRAFT', 422);
            }
            if ($draft->feature === 'scenario_generate') {
                $settings = app(DailyChallengeSettings::class)->get();
                $rules = WorkspaceRules::get($settings);
                if (! $allowPrivateTestReview) KeywordCooldown::assertAvailable($data, KeywordCooldown::date($draft), $rules, (int) $id);
                if (WorkspaceRules::active($settings) || str_starts_with($draft->slot_key, 'daily-test:')) {
                    $issues = \App\Domain\DailyChallenge\Services\GenerationTemplate::mandatoryIssues($data, $rules);
                    if ($issues) throw new AiFailure($issues[0], 422);
                }
            }
            if (($releaseImmediately && $draft->feature !== 'trend_draft') || ($trendPublication !== null && ($draft->feature !== 'trend_draft' || Carbon::instance($trendPublication)->isPast()))) throw new AiFailure('INVALID_PUBLICATION_DATE', 422);
            if ($draft->feature === 'trend_draft') {
                if (\App\Domain\Careers\Services\CareerTrendGeneration::qualityHeld($draft->trend_quality)) throw new AiFailure('TREND_QUALITY_BELOW_MINIMUM', 422);
                $this->assertTrendDistinct($draft, $data);
                $sources = DB::table('trend_sources')->whereIn('id',
                    json_decode($draft->source_refs_json, true) ?: [])->whereIn('rights_status', ['verified','research'])->pluck('canonical_url')->all();
                if (empty($data['source_urls']) || array_diff($data['source_urls'], $sources)) {
                    throw new AiFailure('UNVERIFIED_SOURCES', 422);
                }
            }
            DB::table('ai_editorial_drafts')->where('id', $id)->update([
                'status' => 'approved', 'reviewed_by' => $actor->id, 'updated_at' => now(),
                ...($trendPublication !== null ? ['publication_at' => Carbon::instance($trendPublication)->utc()] : ($releaseImmediately ? ['publication_at' => null] : [])),
            ]);
            $this->access->audit($actor->id, 'editorial.approve', 'ai_editorial_drafts',
                $id, ['status' => $draft->status], ['status' => 'approved', ...($trendPublication !== null ? ['publication_at' => Carbon::instance($trendPublication)->utc()->toIso8601String()] : ($releaseImmediately ? ['publication_at' => null] : []))], $reason);
            if ($draft->feature === 'scenario_generate' && $rules['cover_enabled'] && $draft->cover_status === null) {
                DB::afterCommit(function () use ($id): void {
                    try { app(\App\Domain\DailyChallenge\Services\DailyChallengeCoverWorkflow::class)->queue($id); }
                    catch (AiFailure) { /* Approval remains valid; the workspace exposes the pending cover and retry action. */ }
                    catch (\Throwable $failure) { report(new \RuntimeException('Daily Challenge cover admission failed for draft '.$id.' ('.$failure::class.').')); }
                });
            }
            if ($draft->feature === 'trend_draft') {
                DB::afterCommit(function () use ($id): void {
                    try { app(\App\Domain\Careers\Services\CareerTrendCoverWorkflow::class)->queue($id); }
                    catch (\Throwable $failure) { report(new \RuntimeException('Career Trend cover admission failed for draft '.$id.' ('.$failure::class.').')); }
                });
            }
        });
    }

    public function publishAutomaticTrend(User $actor, int $id): ?int
    {
        if (! config('insights.enabled')) return null;
        $this->access->authorize($actor, 'ai.manage_editorial');
        return DB::transaction(function () use ($actor, $id): ?int {
            $settingsRow = DB::table('career_trend_settings')->where('id', 1)->lockForUpdate()->first();
            $settings = \App\Domain\Careers\Services\CareerTrendSettings::normalize(json_decode($settingsRow->settings ?? '{}', true) ?: []);
            if (! $settings['automation_enabled'] || $settings['publishing_mode'] !== 'automatic' || ! $settings['quality_enabled'] || (int) ($settings['auto_publish_by'] ?? 0) !== (int) $actor->id) return null;
            if (! empty($settings['approval_workflow']) && $settings['approval_workflow'] === 'manual_only') return null;
            $draft = DB::table('ai_editorial_drafts')->where('id', $id)->where('feature', 'trend_draft')->lockForUpdate()->first();
            if (! $draft || $draft->status !== 'pending_review' || ! str_starts_with($draft->slot_key, 'trend-scheduled:') || ! $draft->publication_at || Carbon::parse($draft->publication_at)->isFuture() || ! $draft->payload_encrypted || ! $draft->trend_quality) return null;
            $quality = json_decode($draft->trend_quality, true);
            if ((int) ($quality['score'] ?? 0) < max((int) $settings['quality_minimum'], (int) ($quality['minimum'] ?? 100))) return null;
            $data = json_decode(Crypt::decryptString($draft->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
            if (($data['article_meta']['publishingMode'] ?? null) !== 'automatic') return null;
            if (! empty($settings['sensitive_hold_policy']) && $settings['sensitive_hold_policy'] !== 'none') {
                $sensitiveKeywords = \App\Domain\DailyChallenge\Services\WorkspaceRules::list($settings['sensitive_content_policy'] ?? '', '/[,\r\n]+/');
                if ($sensitiveKeywords) {
                    $content = [$data['title'] ?? '', $data['summary'] ?? '', $data['body_markdown'] ?? ''];
                    if (\App\Domain\DailyChallenge\Services\WorkspaceRules::matchingKeywords($sensitiveKeywords, $content)) return null;
                }
            }
            // A draft edited by a human must be explicitly approved. Never auto-approve a held decision.
            $request = DB::table('ai_requests')->where('id', $draft->request_id)->where('feature_code', 'trend_draft')->where('subject_type', 'editorial_draft')->where('subject_id', $id)->where('status', 'completed')->whereNull('error_code')->where('schema_version', 5)->first(['result_encrypted']);
            if (! $request?->result_encrypted || json_decode(Crypt::decryptString($request->result_encrypted), true, 512, JSON_THROW_ON_ERROR) !== $data) return null;
            if ($settings['cover_enabled'] && ($data['article_meta']['coverEnabled'] ?? true) && ($draft->cover_status !== 'ready' || ! $draft->cover_image_path)) return null;
            // Do not represent AI-only source/claim checks as independent verification. Automatic release
            // is deliberately limited to evidence previously verified by an editor.
            $eligible = DB::table('trend_sources')->whereIn('id', json_decode($draft->source_refs_json, true) ?: [])->whereIn('canonical_url', $data['source_urls'])->where('rights_status', 'verified')->pluck('canonical_url')->all();
            if (array_diff($data['source_urls'], $eligible)) return null;
            $this->approve($actor, $id, 'Automatically approved under the explicitly enabled validated Trends & News policy');
            return $this->publish($actor, $id, 'Automatically published under the explicitly enabled validated Trends & News policy');
        }, 3);
    }

    public function publish(User $actor, int $id, string $reason, bool $releaseTrendNow = false): int
    {
        $this->access->authorize($actor, 'ai.manage_editorial');
        return DB::transaction(function () use ($actor, $id, $reason, $releaseTrendNow): int {
            if (DB::table('ai_editorial_drafts')->where('id', $id)->where('feature', 'trend_draft')->exists()) {
                if (! config('insights.enabled')) throw new AiFailure('FEATURE_DISABLED', 503);
                DB::table('career_trend_settings')->where('id', 1)->lockForUpdate()->first();
            }
            if (DB::table('ai_editorial_drafts')->where('id', $id)->where('feature', 'scenario_generate')->exists()) {
                DB::table('daily_challenge_settings')->where('id', 1)->lockForUpdate()->first();
            }
            $draft = DB::table('ai_editorial_drafts')->where('id', $id)->lockForUpdate()->first();
            if (! $draft || $draft->status !== 'approved' || $draft->reviewed_by === null) {
                throw new AiFailure('DRAFT_NOT_APPROVED', 409);
            }
            if ($releaseTrendNow && $draft->feature !== 'trend_draft') throw new AiFailure('INVALID_EDITORIAL_DRAFT', 422);
            $data = json_decode(Crypt::decryptString($draft->payload_encrypted), true);
            if ($draft->feature === 'scenario_generate') {
                if (str_starts_with($draft->slot_key, 'daily-backup:') || str_starts_with($draft->slot_key, 'daily-failed:') || str_starts_with($draft->slot_key, 'daily-test:')) throw new AiFailure('DRAFT_NOT_SCHEDULED', 409);
                $policy = app(DailyChallengeSettings::class)->get();
                if ($policy->generate_time && str_starts_with($draft->slot_key, 'daily-scenario:')) {
                    $published = $this->publishAutomatedScenario($id, $actor->id);
                    if (! $published) throw new AiFailure('DRAFT_NOT_SCHEDULED', 409);
                    return $published;
                }
                $publishedId = $this->persistScenario($draft, $data, $actor->id);
                $subject = 'scenarios';
            } elseif ($draft->feature === 'trend_draft') {
                if (\App\Domain\Careers\Services\CareerTrendGeneration::qualityHeld($draft->trend_quality)) throw new AiFailure('TREND_QUALITY_BELOW_MINIMUM', 422);
                $this->assertTrendDistinct($draft, $data);
                \App\Domain\Careers\Services\CareerTrendArticleTemplate::assertFreshForRelease($data['article_meta'] ?? [], new \DateTimeImmutable());
                if (! $releaseTrendNow && $draft->publication_at && Carbon::parse($draft->publication_at)->isFuture()) {
                    throw new AiFailure('PUBLICATION_NOT_DUE', 409);
                }
                $sources = DB::table('trend_sources')->whereIn('id', json_decode($draft->source_refs_json, true) ?: [])
                    ->whereIn('rights_status', ['verified','research'])->get();
                if ($sources->isEmpty() || empty($data['source_urls']) || array_diff($data['source_urls'], $sources->pluck('canonical_url')->all())) {
                    throw new AiFailure('UNVERIFIED_SOURCES', 422);
                }
                $cover = $draft->cover_image_path ?? null;
                $coverEnabled = ($data['article_meta']['coverEnabled'] ?? true) && app(\App\Domain\Careers\Services\CareerTrendSettings::class)->get()['cover_enabled'];
                if ($coverEnabled && ($draft->cover_status !== 'ready' || ! $cover)
                    && ! ($releaseTrendNow && isset($data['article_meta']) && in_array($draft->cover_status, ['failed', 'unknown'], true))) throw new AiFailure('COVER_IMAGE_NOT_READY', 409);
                $presentation = array_diff_key($data['article_meta'] ?? [], ['category' => true, 'imageBrief' => true, 'coverStyle' => true]);
                if ($coverEnabled && $cover && $draft->cover_status === 'ready') {
                    $bytes = \Illuminate\Support\Facades\Storage::disk('local')->get($cover);
                    if (! is_string($bytes)) throw new AiFailure('IMAGE_STORAGE_FAILED', 503);
                    // Generation already verifies exact requested dimensions. Accept its stored
                    // image even if the shared connection was changed after generation.
                    if (\App\Domain\AI\Services\EditorialImageConnection::actualSize($bytes) === null) throw new AiFailure('INVALID_COVER_IMAGE', 422);
                    if (! \Illuminate\Support\Facades\Storage::disk('public')->put($cover, $bytes)) throw new AiFailure('IMAGE_STORAGE_FAILED', 503);
                    $url = \Illuminate\Support\Facades\Storage::disk('public')->url($cover);
                    $presentation = [...$presentation, 'thumbnail' => $url, 'hero' => $url, 'attribution' => 'AI-generated editorial illustration'];
                }
                $articleId = DB::table('trend_articles')->insertGetId([
                    'presentation' => $presentation ? json_encode($presentation, JSON_THROW_ON_ERROR) : null,
                    'slug' => mb_substr(Str::slug($data['title']), 0, 150).'-'.$draft->id,
                    'title' => mb_substr($data['title'], 0, 180),
                    'summary' => $data['summary'], 'body_markdown' => $data['body_markdown'],
                    ...(isset($data['article_meta']['category']) ? ['category' => $data['article_meta']['category']] : []),
                    'status' => 'published', 'ai_generated' => true, 'approved_by' => $actor->id,
                    'published_at' => now(), 'created_at' => now(), 'updated_at' => now(),
                ]);
                foreach ($sources->whereIn('canonical_url', $data['source_urls']) as $source) {
                    DB::table('trend_article_sources')->insert([
                        'article_id' => $articleId, 'source_id' => $source->id,
                    ]);
                }
                DB::table('trend_article_versions')->insert([
                    'article_id' => $articleId, 'version' => 1, 'editor_id' => $actor->id,
                    'body_markdown' => $data['body_markdown'], 'change_summary' => 'Initial approved AI draft',
                    'created_at' => now(), 'updated_at' => now(),
                ]);
                $subject = 'trend_articles';
                $publishedId = $articleId;
            } else {
                throw new AiFailure('INVALID_EDITORIAL_DRAFT', 422);
            }
            DB::table('ai_editorial_drafts')->where('id', $id)->update([
                'status' => 'published', 'published_at' => now(), 'updated_at' => now(),
                ...($releaseTrendNow ? ['publication_at' => now()] : []),
            ]);
            $this->access->audit($actor->id, $releaseTrendNow ? 'career_trends.release' : 'editorial.publish', $subject,
                $publishedId, null, ['draft_id' => $id], $reason);
            return $publishedId;
        }, 3);
    }

    /** Explicit administrator release is independent of the automatic calendar. */
    public function releaseScenario(User $actor, int $id): int
    {
        $this->access->authorize($actor, 'ai.manage_editorial');
        return DB::transaction(function () use ($actor, $id): int {
            DB::table('daily_challenge_settings')->where('id', 1)->lockForUpdate()->firstOrFail();
            $draft = DB::table('ai_editorial_drafts')->where('id', $id)->where('feature', 'scenario_generate')->lockForUpdate()->firstOrFail();
            if ($draft->status !== 'approved' || ! $draft->reviewed_by || ! $draft->payload_encrypted) {
                throw new AiFailure('DRAFT_NOT_APPROVED', 409);
            }
            if ($draft->request_id && ! DB::table('ai_requests')->where('id', $draft->request_id)->where('status', 'completed')->exists()) {
                throw new AiFailure('GENERATION_NOT_COMPLETED', 409);
            }
            if (in_array($draft->cover_status, ['queued', 'running', 'unknown'], true)) {
                throw new AiFailure('COVER_GENERATION_IN_PROGRESS', 409);
            }
            $data = json_decode(Crypt::decryptString($draft->payload_encrypted), true, 512, JSON_THROW_ON_ERROR);
            $day = now('Asia/Dhaka')->toDateString();
            $scenarioId = $this->persistScenario($draft, $data, $actor->id, manualReleaseDate: $day);
            DB::table('ai_editorial_drafts')->where('id', $id)->update([
                'status' => 'published', 'publication_at' => now(), 'published_at' => now(), 'updated_at' => now(),
                // Early human release must not reserve a future automatic date.
                'slot_key' => str_starts_with($draft->slot_key, 'daily-scenario:') && $draft->slot_key !== 'daily-scenario:'.$day
                    ? 'daily-released:'.$draft->id : $draft->slot_key,
            ]);
            $this->access->audit($actor->id, 'daily_challenge.draft.release', 'scenarios', $scenarioId,
                null, ['draft_id' => $id, 'slot' => $day], 'Administrator released approved challenge immediately');
            return $scenarioId;
        }, 3);
    }

    /** Intentionally distinct from human approve/publish: only an explicitly enabled
     * daily slot may go live without staff sign-off. The draft lock and unique slot
     * make scheduler retries idempotent. */
    public function publishAutomatedScenario(int $id, ?int $archiveActorId = null): ?int
    {
        $policy = app(DailyChallengeSettings::class);
        $settings = $policy->get();
        // Publishing validated, persisted content does not require another provider request.
        if (! $settings->enabled || (! $settings->generate_time && ! $settings->auto_publish) || ! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) {
            return null;
        }
        return DB::transaction(function () use ($id, $policy, $archiveActorId, $settings): ?int {
            DB::table('daily_challenge_settings')->where('id', 1)->lockForUpdate()->first();
            $draft = DB::table('ai_editorial_drafts')->where('id', $id)->lockForUpdate()->first();
            if (! $draft || $draft->feature !== 'scenario_generate'
                || ! in_array($draft->status, $settings->auto_publish ? (empty($settings->workspace_rules) && ! $settings->generate_time ? ['pending_review', 'scheduled', 'approved'] : ['scheduled', 'approved']) : ['approved'], true) || ! $draft->payload_encrypted
                || ! str_starts_with($draft->slot_key, 'daily-scenario:')
                || ! $draft->publication_at || Carbon::parse($draft->publication_at)->isFuture()) {
                return null;
            }
            if (! $settings->auto_publish && ! $draft->reviewed_by) return null;
            $day = substr($draft->slot_key, strlen('daily-scenario:'));
            if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $day)) {
                throw new AiFailure('INVALID_PUBLICATION_DATE', 422);
            }
            // Historical slots only enter the archive via an explicit admin recovery.
            $expired = $day < now('Asia/Dhaka')->toDateString() || Carbon::parse($draft->publication_at)
                ->addHours((int) $policy->get()->expiry_hours)->lessThanOrEqualTo(now());
            $archive = $expired && ((bool) $draft->archive_recovery || $archiveActorId !== null);
            if (! WorkspaceRules::eligibleDay($settings, $day) && ! ($expired && $archiveActorId !== null)) return null;
            if ($expired && ! $archive) return null;
            $generation = $draft->request_id ? DB::table('ai_requests')->where('id', $draft->request_id)->first(['status', 'schema_version', 'error_code', 'payload_encrypted']) : null;
            if ($draft->request_id && $generation?->status !== 'completed') {
                throw new AiFailure('GENERATION_NOT_COMPLETED', 409);
            }
            // New template changes must not silently publish previously generated AI content.
            if ($draft->status !== 'approved' && (\App\Domain\DailyChallenge\Services\WorkspaceRules::active($settings)
                || (int) ($generation?->schema_version ?? 0) >= \App\Domain\DailyChallenge\Services\GenerationTemplate::SCHEMA_VERSION)) {
                $pinned = [];
                try {
                    if ($generation?->payload_encrypted) $pinned = json_decode(Crypt::decryptString($generation->payload_encrypted), true, 512, JSON_THROW_ON_ERROR)['context']['context']['editorial_brief']['workspace_template'] ?? [];
                } catch (\Throwable) { /* An unverifiable snapshot requires review. */ }
                if ((int) ($generation?->schema_version ?? 0) < GenerationTemplate::SCHEMA_VERSION || $generation?->error_code !== null
                    || ! GenerationTemplate::matchesSnapshot($pinned, WorkspaceRules::get($settings))) {
                    DB::table('ai_editorial_drafts')->where('id', $id)->update(['status' => 'pending_review', 'updated_at' => now()]);
                    if ($generation && $generation->error_code === null) DB::table('ai_requests')->where('id', $draft->request_id)->update([
                        'error_code' => 'TEMPLATE_REVIEW_REQUIRED',
                        'generation_diagnostics' => \App\Domain\DailyChallenge\Services\CorrectiveGeneration::diagnostics(['TEMPLATE_MISMATCH'], 'publication', 'TEMPLATE_CHANGED_OR_UNVERIFIED'),
                    ]);
                    return null;
                }
            }
            $data = json_decode(Crypt::decryptString($draft->payload_encrypted), true);
            if (! is_array($data)) {
                throw new AiFailure('INVALID_EDITORIAL_DRAFT', 422);
            }
            $rules = \App\Domain\DailyChallenge\Services\WorkspaceRules::get($settings);
            // Approval does not override keyword/topic cooldown. Final persistence rechecks under lock.
            if (KeywordCooldown::conflicts($data, $day, $rules, (int) $draft->id)) {
                DB::table('ai_editorial_drafts')->where('id', $id)->update(['status' => 'pending_review', 'updated_at' => now()]);
                if ($generation) DB::table('ai_requests')->where('id', $draft->request_id)->update([
                    'error_code' => 'KEYWORD_VIOLATION',
                    'generation_diagnostics' => \App\Domain\DailyChallenge\Services\CorrectiveGeneration::diagnostics(['KEYWORD_VIOLATION'], 'publication', 'KEYWORD_COOLDOWN'),
                ]);
                return null;
            }
            if ($draft->status !== 'approved' && (int) ($generation?->schema_version ?? 0) >= \App\Domain\DailyChallenge\Services\GenerationTemplate::SCHEMA_VERSION
                && \App\Domain\DailyChallenge\Services\WorkspaceRules::recentSimilarityViolation($data, (float) $rules['similarity'])) {
                DB::table('ai_editorial_drafts')->where('id', $id)->update(['status' => 'pending_review', 'updated_at' => now()]);
                DB::table('ai_requests')->where('id', $draft->request_id)->update([
                    'error_code' => 'SIMILARITY_VIOLATION',
                    'generation_diagnostics' => \App\Domain\DailyChallenge\Services\CorrectiveGeneration::diagnostics(['SIMILARITY_VIOLATION'], 'publication'),
                ]);
                return null;
            }
            if ($rules['cover_enabled'] && ($draft->cover_status !== 'ready' || ! $draft->cover_image_path)) return null;
            $scenarioId = $this->persistScenario($draft, $data, $draft->reviewed_by ? (int) $draft->reviewed_by : null, $archive, true);
            DB::table('ai_editorial_drafts')->where('id', $id)->update([
                'status' => 'published', 'published_at' => now(), 'updated_at' => now(),
            ]);
            $this->access->audit($archiveActorId, 'editorial.auto_publish', 'scenarios', $scenarioId,
                null, ['draft_id' => $id, 'slot' => $day, 'archive' => $archive, 'requested_by' => $archiveActorId],
                'Automated daily publication explicitly enabled by administrator');
            return $scenarioId;
        }, 3);
    }

    private function persistScenario(object $draft, array $data, ?int $actorId, bool $archive = false, bool $cooldownChecked = false, ?string $manualReleaseDate = null): int
    {
        $data = app(AiFeatureCatalog::class)->validate('scenario_generate', $data);
        $rubric = $data['rubric_criteria'];
        $max = array_sum(array_map(fn ($item) => (int) $item['max_points'], $rubric));
        $keys = array_column($rubric, 'key');
        if ($max !== 10 || count($rubric) < 2 || count($rubric) > 6
            || count($keys) !== count(array_unique($keys))
            || count($data['known_facts']) < 2 || count($data['topics']) < 1
            || mb_strlen($data['title']) > 180 || mb_strlen($data['summary']) > 1500
            || mb_strlen($data['situation']) > 6000 || mb_strlen($data['learner_prompt']) > 1500) {
            throw new AiFailure('INVALID_EDITORIAL_DRAFT', 422);
        }
        foreach ($rubric as $criterion) {
            if (! preg_match('/^[a-z][a-z0-9_]{0,59}$/', $criterion['key'])
                || (int) $criterion['max_points'] < 1 || (int) $criterion['max_points'] > 10) {
                throw new AiFailure('INVALID_RUBRIC', 422);
            }
        }
        $slot = $manualReleaseDate ?? (str_starts_with($draft->slot_key, 'daily-scenario:')
            ? substr($draft->slot_key, strlen('daily-scenario:')) : null);
        $cover = $draft->cover_status === 'ready' ? ($draft->cover_image_path ?? null) : null;
        $settings = app(DailyChallengeSettings::class)->get();
        if ($slot && $manualReleaseDate === null && ! $cooldownChecked) KeywordCooldown::assertAvailable($data, $slot, WorkspaceRules::get($settings), (int) $draft->id);
        if (WorkspaceRules::active($settings)) {
            $issues = \App\Domain\DailyChallenge\Services\GenerationTemplate::mandatoryIssues($data, WorkspaceRules::get($settings));
            if ($issues) throw new AiFailure($issues[0], 422);
        }
        if ($slot && \App\Domain\DailyChallenge\Services\WorkspaceRules::get($settings)['cover_enabled'] && ($draft->cover_status !== 'ready' || ! $cover)) throw new AiFailure('COVER_IMAGE_NOT_READY', 409);
        if ($cover) {
            $bytes = \Illuminate\Support\Facades\Storage::disk('local')->get($cover);
            if (! is_string($bytes) || ! \Illuminate\Support\Facades\Storage::disk('public')->put($cover, $bytes)) throw new AiFailure('IMAGE_STORAGE_FAILED', 503);
        }
        $expires = $manualReleaseDate === null && $slot && $draft->publication_at
            ? Carbon::parse($draft->publication_at)->addHours((int) $settings->expiry_hours)
            : now()->addHours((int) $settings->expiry_hours);
        $publishedAt = now();
        if ($archive) $expires = $publishedAt->copy();
        $slug = Str::slug($data['title']).'-'.$draft->id;
        $id = DB::table('scenarios')->insertGetId([
            'slug' => $slug, 'title' => $data['title'], 'cover_image_path' => $cover,
            'summary' => $data['summary'],
            'situation' => $data['situation']."\n\n".$data['learner_prompt'],
            'known_facts' => json_encode($data['known_facts'], JSON_THROW_ON_ERROR),
            'topics' => json_encode($data['topics'], JSON_THROW_ON_ERROR),
            'difficulty' => mb_substr($data['difficulty'], 0, 32),
            'focus' => mb_substr($data['focus'], 0, 80), 'minutes' => 10,
            'status' => $archive || $expires->isPast() ? 'closed' : 'published',
            'rubric_version' => 1, 'ai_generated' => (bool) ($draft->created_by_ai ?? true),
            'daily_slot' => $slot, 'expires_at' => $expires,
            'published_at' => $publishedAt, 'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('scenario_rubric_versions')->insert([
            'scenario_id' => $id, 'version' => 1,
            'criteria_json' => json_encode($rubric, JSON_THROW_ON_ERROR), 'max_score' => 10,
            'approved_by' => $actorId, 'created_at' => now(), 'updated_at' => now(),
        ]);
        return $id;
    }

}
