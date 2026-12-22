<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Import only when enabled; never scrape during a public web request.
if (config('jobspy.enabled')) {
    Schedule::command('careers:fetch')->twiceDaily(8, 20)->withoutOverlapping();
}

// Durable request rows are also the transactional outbox; a missed dispatch is recovered safely.
Artisan::command('ai:recover', function (): void {
    $pending = \Illuminate\Support\Facades\DB::table('ai_requests')
        ->where('status', 'queued')->where('lease_until', '<=', now())
        ->where(fn ($query) => $query->whereNull('retry_at')->orWhere('retry_at', '<=', now()))
        ->orderBy('id')->limit(100)->get(['id', 'feature_code', 'dispatch_count']);
    foreach ($pending as $row) {
        if ($row->dispatch_count >= 5) {
            app(\App\Domain\AI\Services\AiExecutionService::class)
                ->fail($row->id, 'QUEUE_DELIVERY_FAILED');
            continue;
        }
        $claimed = \Illuminate\Support\Facades\DB::table('ai_requests')
            ->where('id', $row->id)->where('status', 'queued')
            ->where('lease_until', '<=', now())
            ->where(fn ($query) => $query->whereNull('retry_at')->orWhere('retry_at', '<=', now()))->update([
                'lease_until' => now()->addSeconds(config('pm-ai.lease_seconds')),
                'dispatch_count' => $row->dispatch_count + 1, 'updated_at' => now(),
            ]);
        if ($claimed) {
            \App\Domain\AI\Jobs\ExecuteAiRequest::dispatch($row->id, \App\Domain\AI\Jobs\ExecuteAiRequest::timeoutFor($row->feature_code))
                ->onQueue(\App\Domain\AI\Jobs\ExecuteAiRequest::queueFor($row->feature_code));
        }
    }
    // A running request that outlived its lease is ambiguous, NOT assumed refundable.
    \Illuminate\Support\Facades\DB::table('ai_requests')->where('status', 'running')
        ->where('lease_until', '<', now())->update([
            'status' => 'provider_status_unknown', 'error_code' => 'RECONCILING',
            'updated_at' => now(),
        ]);
    $this->info('AI recovery scan completed; unresolved provider calls remain held for reconciliation.');
})->purpose('Safely recover queued AI jobs and flag ambiguous provider outcomes');

Artisan::command('ai:expire-grants', function (): void {
    $this->info('Expired grants: '.app(\App\Domain\AI\Services\AiCreditService::class)->expire());
})->purpose('Expire only available credits through auditable ledger events');

Artisan::command('ai:grant-cycles', function (): void {
    $this->info('New paid subscription cycle grants: '.
        app(\App\Domain\AI\Services\AiSubscriptionGrantService::class)->grantDueCycles());
})->purpose('Idempotently grant approved credits for verified paid subscription cycles');

Artisan::command('ai:grant-complimentary {--user= : Restrict issuance to one eligible member ID}', function (): int {
    $option = $this->option('user');
    if ($option !== null && (! preg_match('/\A[1-9][0-9]*\z/', (string) $option)
        || filter_var($option, FILTER_VALIDATE_INT) === false)) {
        $this->error('Use a valid positive member ID.');

        return 1;
    }
    $count = app(\App\Domain\AI\Services\AiComplimentaryGrantService::class)
        ->grantDueCycles($option === null ? null : (int) $option);
    $this->info('New complimentary cycle grants: '.$count);
    if ($count === 0 && $option !== null) {
        $this->line('No new grant: check active verified member, complimentary membership, allowance, feature flags and existing monthly grant.');
    }

    return 0;
})->purpose('Grant monthly plan credits to eligible complimentary Plus and Pro members');

Artisan::command('ai:prepare-scenarios', function (): void {
    if (! config('pm-ai.editorial_enabled')) {
        return;
    }
    $policy = app(\App\Domain\DailyChallenge\Services\DailyChallengeSettings::class);
    $settings = $policy->get();
    if (! $settings->enabled || (! $settings->generate_time && ! $settings->auto_publish)) return;
    $service = app(\App\Domain\AI\Services\AiEditorialService::class);
    // Prepare today and tomorrow only, so outages do not exhaust an entire week's budget.
    for ($offset = 0; $offset <= ($settings->generate_time ? 0 : 1); $offset++) {
        $date = now('Asia/Dhaka')->addDays($offset)->toDateString();
        if (! \App\Domain\DailyChallenge\Services\WorkspaceRules::eligibleDay($settings, $date)) continue;
        if ($settings->generate_time && (now('Asia/Dhaka')->format('H:i') < $settings->generate_time || now('Asia/Dhaka')->format('H:i') > $settings->publish_time)) continue;
        try {
            if (! $policy->isReady()) {
                \App\Domain\DailyChallenge\Services\GenerationFailureNotifier::admission($date,'EDITORIAL_NOT_CONFIGURED');
                if ($settings->generate_time) app(\App\Domain\DailyChallenge\Services\WorkspaceFallback::class)->select($date, true);
                continue;
            }
            $result = $service->queueScenarioSlot($date);
            if (isset($result['retry_limit_reached'])) app(\App\Domain\DailyChallenge\Services\WorkspaceFallback::class)->select($date);
            $this->line($date.': '.($result['status'] ?? 'queued'));
        } catch (\App\Domain\AI\Support\AiFailure $failure) {
            if (in_array($failure->safeCode, ['TOPIC_COOLDOWN','TOPIC_POOL_EMPTY','MODERATION_NOT_CONFIGURED','EDITORIAL_NOT_CONFIGURED','PROVIDER_NOT_CONFIGURED'], true)) {
                app(\App\Domain\DailyChallenge\Services\WorkspaceFallback::class)->select($date, true);
            }
            \App\Domain\DailyChallenge\Services\GenerationFailureNotifier::admission($date,$failure->safeCode);
            $this->warn($date.': '.$failure->safeCode);
        } catch (\Throwable $failure) {
            report(new \RuntimeException('Daily Challenge admission failed for '.$date.' ('.$failure::class.').'));
            \App\Domain\DailyChallenge\Services\GenerationFailureNotifier::admission($date,'GENERATION_ADMISSION_FAILED');
            $this->warn($date.': GENERATION_ADMISSION_FAILED');
        }
    }
})->purpose('Prepare unique Daily Challenge drafts for scheduled automatic publication');

Artisan::command('ai:publish-approved', function (): void {
    if (! config('pm-ai.editorial_enabled')) {
        return;
    }
    $policy = app(\App\Domain\DailyChallenge\Services\DailyChallengeSettings::class);
    $settings = $policy->get();
    if (! $settings->enabled || ! $policy->isReady()) return;
    $drafts = \Illuminate\Support\Facades\DB::table('ai_editorial_drafts')
        ->where('feature', 'scenario_generate')->where('status', 'approved')
        ->where('slot_key', 'daily-scenario:'.now('Asia/Dhaka')->toDateString())
        ->where('publication_at', '<=', now())->when(\App\Domain\DailyChallenge\Services\WorkspaceRules::get($settings)['cover_enabled'], fn ($q) => $q->where('cover_status', 'ready'))->orderBy('id')->limit(30)->get();
    $service = app(\App\Domain\AI\Services\AiEditorialService::class);
    foreach ($drafts as $draft) {
        $approver = \App\Models\User::find($draft->reviewed_by);
        if ($approver && $approver->is_admin) {
            $service->publish($approver, $draft->id, 'Scheduled publication of previously approved draft');
        }
    }
})->purpose('Publish due challenges ONLY after recorded staff approval');


Artisan::command('daily-challenge:prepare-covers', function (): void {
    if (! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) return;
    $settings = app(\App\Domain\DailyChallenge\Services\DailyChallengeSettings::class)->get();
    // Queued requests have not contacted the provider; a stale queue delivery can be retried explicitly.
    \Illuminate\Support\Facades\DB::table('ai_editorial_drafts')->where('feature', 'scenario_generate')->where('cover_status', 'queued')->where('updated_at', '<', now()->subMinutes(15))->update(['cover_status' => 'failed', 'cover_error_code' => 'QUEUE_DELIVERY_FAILED', 'updated_at' => now()]);
    \Illuminate\Support\Facades\DB::table('ai_editorial_drafts')->where('feature', 'scenario_generate')->where('cover_status', 'running')->where('updated_at', '<', now()->subMinutes(5))->update(['cover_status' => 'unknown', 'cover_error_code' => 'IMAGE_JOB_INTERRUPTED', 'updated_at' => now()]);
    if (! \App\Domain\DailyChallenge\Services\WorkspaceRules::get($settings)['cover_enabled']) return;
    if (! app(\App\Domain\AI\Services\EditorialImageConnection::class)->ready()) return;
    $ids = \Illuminate\Support\Facades\DB::table('ai_editorial_drafts')->where('feature', 'scenario_generate')
        ->whereIn('status', ['pending_review', 'scheduled', 'approved'])->whereNotNull('payload_encrypted')->whereNull('cover_status')
        ->where(function ($q) use ($settings) {
            $q->where(fn ($approved) => $approved->where('status', 'approved')->whereNotNull('reviewed_by')
                ->where(fn ($key) => $key->where('slot_key', 'like', 'daily-test:%')->orWhere('slot_key', 'like', 'daily-backup:%')));
            if ($settings->enabled) $q->orWhere(fn ($scheduled) => $scheduled->whereIn('slot_key', ['daily-scenario:'.now('Asia/Dhaka')->toDateString(), 'daily-scenario:'.now('Asia/Dhaka')->addDay()->toDateString()])->orWhere(fn ($archive) => $archive->where('archive_recovery', true)->where('slot_key', 'like', 'daily-scenario:%')));
        })
        ->orderBy('publication_at')->limit(5)->pluck('id');
    $covers = app(\App\Domain\DailyChallenge\Services\DailyChallengeCoverWorkflow::class);
    foreach ($ids as $id) {
        try { $covers->queue((int) $id); }
        catch (\App\Domain\AI\Support\AiFailure $failure) { $this->warn('Draft '.$id.': '.$failure->safeCode); }
        catch (\Throwable $failure) { report(new \RuntimeException('Cover queue admission failed for draft '.$id.' ('.$failure::class.').')); }
    }
})->purpose('Queue one metered cover per eligible daily draft');

Artisan::command('daily-challenge:retry-cover {draft} {--trend : Retry a Career Trends cover instead}', function (): void {
    if (! app(\App\Domain\AI\Services\EditorialImageConnection::class)->ready()) { $this->error('Configure the editorial image connection and pricing first.'); return; }
    $id = (int) $this->argument('draft');
    $feature = $this->option('trend') ? 'trend_draft' : 'scenario_generate';
    if ($feature === 'scenario_generate') {
        if (! \Illuminate\Support\Facades\DB::table('ai_editorial_drafts')->where('id', $id)->where('feature', $feature)->where('cover_status', 'failed')->where('status', '!=', 'published')->exists()) { $this->error('Only confirmed failed, unpublished covers may be retried here.'); return; }
        try { app(\App\Domain\DailyChallenge\Services\DailyChallengeCoverWorkflow::class)->queue($id, retry: true); }
        catch (\App\Domain\AI\Support\AiFailure $failure) { $this->error($failure->safeCode); }
        return;
    }
    $changed = \Illuminate\Support\Facades\DB::table('ai_editorial_drafts')->where('id', $id)->where('feature', $feature)
        ->whereIn('status', ['pending_review', 'approved'])->where('cover_status', 'failed')->update(['cover_status' => 'queued', 'cover_error_code' => null, 'cover_request_id' => null, 'updated_at' => now()]);
    if (! $changed) { $this->error('Only confirmed failed, unpublished covers may be retried. Reconcile unknown outcomes first.'); return; }
    app(\App\Domain\Careers\Services\CareerTrendCoverWorkflow::class)->dispatch($id);
})->purpose('Explicitly retry a confirmed failed editorial cover');

Artisan::command('daily-challenge:publish', function (): void {
    $policy = app(\App\Domain\DailyChallenge\Services\DailyChallengeSettings::class);
    $settings = $policy->get();
    if (! $settings->enabled || (! $settings->generate_time && ! $settings->auto_publish) || ! config('pm-ai.enabled') || ! config('pm-ai.editorial_enabled')) return;
    $editorial = app(\App\Domain\AI\Services\AiEditorialService::class);
    $ids = \Illuminate\Support\Facades\DB::table('ai_editorial_drafts')
        ->where('feature', 'scenario_generate')->whereIn('status', ['scheduled', 'pending_review', 'approved'])
        ->where(fn ($query) => $query->where('slot_key', 'daily-scenario:'.now('Asia/Dhaka')->toDateString())
            ->orWhere('archive_recovery', true))
        ->where('publication_at', '<=', now())->orderBy('publication_at')->limit(20)->pluck('id');
    foreach ($ids as $id) {
        try {
            $editorial->publishAutomatedScenario((int) $id);
        } catch (\Throwable $e) {
            // A failed draft must not prevent other due slots from publishing.
            report(new \RuntimeException('Daily Challenge slot '.$id.' could not publish: '.$e::class));
        }
    }
    $settings = $policy->get();
    if ($settings->generate_time && now('Asia/Dhaka')->format('H:i') >= $settings->publish_time) {
        app(\App\Domain\DailyChallenge\Services\WorkspaceFallback::class)->missed(now('Asia/Dhaka')->toDateString());
    }
})->purpose('Publish due Daily Challenge drafts according to the configured release rule');

Artisan::command('daily-challenge:expire', function (): void {
    $this->info('Expired challenges closed: '.app(\App\Domain\DailyChallenge\Services\DailyChallengeSettings::class)->closeExpired());
})->purpose('Close daily discussions at their pinned UTC expiry without deleting their history');

Artisan::command('ai:admin-permission {user_id} {permission}', function (): void {
    $permission = (string) $this->argument('permission');
    $allowed = [
        'ai.view_reports', 'ai.manage_features', 'ai.manage_prompts',
        'ai.manage_prices', 'ai.manage_quotas', 'ai.manage_credits',
        'ai.manage_editorial', 'ai.manage_packages',
    ];
    $userId = (int) $this->argument('user_id');
    $user = \App\Models\User::find($userId);
    if (! $user?->is_admin || ! in_array($permission, $allowed, true)) {
        $this->error('Requires an existing admin account and an allowlisted AI permission.');
        return;
    }
    \Illuminate\Support\Facades\DB::table('ai_admin_permissions')->insertOrIgnore([
        'user_id' => $userId, 'permission' => $permission, 'created_at' => now(),
    ]);
    app(\App\Domain\AI\Services\AiAdminAccess::class)->audit(null,
        'permissions.bootstrap', 'users', $userId, null, ['permission' => $permission],
        'Explicit server-console administrative privilege assignment');
    $this->info('AI permission assigned from server console.');
})->purpose('Server-only bootstrap for granular AI administrative permissions');

if (config('pm-ai.enabled')) {
    Schedule::command('ai:recover')->everyFiveMinutes()->withoutOverlapping();
    Schedule::command('ai:expire-grants')->hourly()->withoutOverlapping();
    Schedule::command('ai:grant-cycles')->everyFifteenMinutes()->withoutOverlapping();
    if (\App\Domain\Billing\Actions\SetTemporaryMembership::honoursExistingGrants()) {
        Schedule::command('ai:grant-complimentary')->everyFifteenMinutes()->withoutOverlapping();
    }
}
Artisan::command('membership:notify', function (): void {
    app(\App\Domain\Billing\Services\MembershipNotices::class)->run();
})->purpose('Send deduplicated membership term reminders and expiry notices');
// The command checks the admin notification setting at runtime.
Schedule::command('membership:notify')->dailyAt('09:00')->timezone('Asia/Dhaka')->withoutOverlapping();
Schedule::command('daily-challenge:expire')->everyMinute()->withoutOverlapping();
if (config('pm-ai.enabled') && config('pm-ai.editorial_enabled')) {
    if (config('insights.enabled')) Schedule::command('ai:prepare-trends')->everyMinute()->withoutOverlapping();
    Schedule::command('ai:prepare-scenarios')->everyMinute()->when(function () {
        $settings = app(\App\Domain\DailyChallenge\Services\DailyChallengeSettings::class)->get();
        $clock = now('Asia/Dhaka')->format('H:i');
        if (! $settings->generate_time) return (int) substr($clock, 3) % 15 === 0;
        return $clock === $settings->generate_time || $clock === $settings->publish_time || (int) substr($clock, 3) % 15 === 0;
    })->withoutOverlapping();
    Schedule::command('daily-challenge:prepare-covers')->everyMinute()->withoutOverlapping();
    Schedule::command('daily-challenge:publish')->everyMinute()->when(function () {
        $settings = app(\App\Domain\DailyChallenge\Services\DailyChallengeSettings::class)->get();
        return $settings->generate_time || (int) now('Asia/Dhaka')->format('i') % 5 === 0;
    })->withoutOverlapping();
}

// Publishes to the on-site newsletter page only; it never sends email. Always registered: the command
// itself checks the deployment switch on every tick, so a stale boot-time value cannot drop the schedule.
Schedule::command('newsletter:prepare')->everyMinute()->withoutOverlapping(10);

// One indexed scan; transport work stays on the existing default queue.
Schedule::call(function (): void {
    $batches = \Illuminate\Support\Facades\DB::table('notifications')
        ->where('notifiable_type', \App\Models\User::class)
        ->where('email_status', 'pending')->where('email_due_at', '<=', now())
        ->select(['notifiable_id', 'email_due_at'])->groupBy('notifiable_id', 'email_due_at')
        ->orderBy('email_due_at')->orderBy('notifiable_id')->limit(200)->get();
    foreach ($batches as $batch) {
        \App\Jobs\DeliverActivityEmail::dispatch((int) $batch->notifiable_id, (string) $batch->email_due_at)->onQueue('default');
    }
})->name('notifications:dispatch-optional-email')->everyMinute()->withoutOverlapping();

Artisan::command('errors:sync-branding', function (): void {
    \App\Support\ErrorPages::syncBranding();
    $this->info('Error page branding snapshot updated.');
})->purpose('Refresh the local error page branding without requiring database access during errors');

// Weekly opt-in digest; each recipient/week is claimed once before mail transport.
if (config('insights.enabled')) Schedule::call(function (): void {
    $week = now('Asia/Dhaka')->startOfWeek()->toDateString();
    \Illuminate\Support\Facades\DB::table('trend_subscribers')->orderBy('user_id')->chunkById(200, function ($rows) use ($week): void {
        foreach ($rows as $row) \App\Jobs\DeliverInsightWeekly::dispatch((int)$row->user_id,$week)->onQueue('default');
    }, 'user_id');
})->name('insights:weekly-digest')->weeklyOn(1,'08:00')->timezone('Asia/Dhaka')->withoutOverlapping();
