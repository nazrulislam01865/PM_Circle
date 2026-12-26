<?php

namespace App\Providers;

use Carbon\CarbonImmutable;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Console\Events\CommandStarting;
use Illuminate\Foundation\DevCommands;
use Illuminate\Http\Request;
use Illuminate\Queue\Events\Looping;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->scoped(\App\Domain\Billing\Queries\ModuleAccess::class);
        $this->app->scoped(\App\Domain\Billing\Queries\CurrentMemberPlan::class);
        $this->app->scoped(\App\Domain\Billing\Queries\MembershipCatalog::class);
        // Separately registered adapters allow a previously used provider to process
        // independently verified refunds after the checkout provider is changed.
        $this->app->bind('payments.gateway.bkash',
            \App\Domain\Billing\Payments\Gateways\UnconfiguredGateway::class);
        $this->app->bind('payments.gateway.nagad',
            \App\Domain\Billing\Payments\Gateways\UnconfiguredGateway::class);
        $this->app->bind('payments.gateway.sslcommerz',
            \App\Domain\Billing\Payments\Gateways\UnconfiguredGateway::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();

        if ($this->app->runningInConsole()) {
            // Let admin pages tell whether the AI queues are being processed, by "queue:work" or "queue:listen".
            Event::listen(function (Looping $event): void {
                \App\Support\WorkerHeartbeat::beat($event->queue);
            });
            Event::listen(function (CommandStarting $event): void {
                if ($event->command === 'queue:work') \App\Support\WorkerHeartbeat::beat((string) ($event->input->getParameterOption('--queue', null) ?: 'default'));
            });
            // "composer dev" otherwise listens to the default queue only, so AI drafts would wait forever.
            if (class_exists(DevCommands::class)) {
                DevCommands::artisan('queue:listen --queue='.config('pm-ai.queue').','.config('pm-ai.editorial_queue').' --tries=1 --timeout=175', 'ai-queue');
                // Nothing else runs the scheduler locally, so scheduled newsletter slots, Daily Challenge
                // releases and AI recovery would never start. Production runs "schedule:run" from cron instead.
                DevCommands::artisan('schedule:work', 'scheduler');
            }
        }

        if (config('community.feed_performance_timing')) {
            DB::listen(static function (\Illuminate\Database\Events\QueryExecuted $query): void {
                if (! app()->bound('request')) return;
                $request = app('request');
                $key = \App\Http\Middleware\FeedPerformanceTiming::ATTRIBUTE;
                $metrics = $request->attributes->get($key);
                if (! is_array($metrics)) return;
                $request->attributes->set($key, ['count' => $metrics['count'] + 1, 'ms' => $metrics['ms'] + $query->time]);
            });
        }

        // Keep demo membership switching independent of unrelated member requests.
        RateLimiter::for('course-lesson-write', fn (Request $request) => Limit::perMinute(30)->by('course-lesson:'.$request->user()->getAuthIdentifier()));
        RateLimiter::for('course-lesson-interaction', function (Request $request) {
            $action = $request->input('action');
            $review = in_array($action, ['review', 'delete-review'], true);
            $contribution = in_array($action, ['comment', 'retry'], true);
            return Limit::perMinute($review ? 20 : ($contribution ? 8 : 60))
                ->by('lesson-interaction:'.($review ? 'review:' : ($contribution ? 'contribution:' : 'practice:')).$request->user()->getAuthIdentifier());
        });

        RateLimiter::for('support-submit', fn ($request) => Limit::perMinute(5)->by('support-submit:'.$request->user()->getAuthIdentifier()));

        // Separate local extraction from generic member throttles and AI quotas.
        RateLimiter::for('resume-assistant-export', fn (Request $request) => Limit::perMinute(10)->by('resume-assistant-export:'.($request->user()?->getAuthIdentifier() ?? $request->ip())));

        RateLimiter::for('resume-assistant-extract', function (Request $request): array {
            $member = (string) ($request->user()?->getAuthIdentifier() ?? $request->ip());
            $mode = $request->boolean('use_ai') ? 'ai' : 'local';
            return [
                Limit::perMinute(3)->by('resume-assistant-extract-minute:'.$mode.':'.$member),
                Limit::perHour(20)->by('resume-assistant-extract-hour:'.$mode.':'.$member),
            ];
        });

        RateLimiter::for('membership-switch', function (Request $request): Limit {
            $member = (string) ($request->user()?->getAuthIdentifier() ?? $request->ip());

            return Limit::perMinute(10)->by('membership-switch:'.$member);
        });

        // Separate page reads, ordinary writes and costly generation from the generic admin bucket.
        RateLimiter::for('admin-daily-workspace', function (Request $request): Limit {
            $actor = (string) ($request->user()?->getAuthIdentifier() ?? $request->ip());
            $scope = $request->route()->getName() ?? $request->method();

            return Limit::perMinute($request->isMethod('GET') ? 60 : 20)->by('daily-workspace:'.$actor.':'.$scope);
        });
        RateLimiter::for('admin-daily-generation', function (Request $request): Limit {
            $actor = (string) ($request->user()?->getAuthIdentifier() ?? $request->ip());

            return Limit::perMinute(5)->by('daily-generation:'.$actor);
        });

        // Diagnostics must not share the generic authenticated request signature.
        // Each feature/action gets its own bounded counter, including queue polling.
        RateLimiter::for('admin-ai-diagnostic', function (Request $request): Limit {
            $actor = (string) ($request->user()?->getAuthIdentifier() ?? $request->ip());
            $scope = $request->route()->getName().':'.$request->route('feature', '');

            return Limit::perMinute(5)->by($actor.':'.$scope);
        });

        RateLimiter::for('admin-ai-workspace-test', function (Request $request): array {
            $actor = (string) ($request->user()?->getAuthIdentifier() ?? $request->ip());
            $target = $request->route()->getName().':'.$request->route('id', $request->route('slot', $request->route('step', '')));
            return [Limit::perMinute(20)->by('workspace:'.$actor), Limit::perMinute(5)->by('workspace:'.$actor.':'.$target)];
        });

        RateLimiter::for('admin-ai-diagnostic-status', function (Request $request): Limit {
            $actor = (string) ($request->user()?->getAuthIdentifier() ?? $request->ip());

            return Limit::perMinute(60)->by($actor.':'.$request->route()->getName().':'.$request->route('feature', ''));
        });

        // Status polling and session reads must never consume the paid-request admission counter.
        RateLimiter::for('member-ai-submit', fn (Request $request) => Limit::perMinute(6)->by((string) $request->user()->getAuthIdentifier()));
        RateLimiter::for('member-ai-status', fn (Request $request) => Limit::perMinute(60)->by((string) $request->user()->getAuthIdentifier()));
        RateLimiter::for('member-ai-session', fn (Request $request) => Limit::perMinute(60)->by((string) $request->user()->getAuthIdentifier()));

        // Repeated clicks and retries are bounded per member, independent of other routes.
        RateLimiter::for('pmp-exam-start', function (Request $request): array {
            $member = (string) ($request->user()?->getAuthIdentifier() ?? $request->ip());

            return [
                Limit::perMinute(20)->by('pmp-exam-start-minute:'.$member),
                Limit::perHour(100)->by('pmp-exam-start-hour:'.$member),
            ];
        });

        // Independent budget: browsing question batches must not throttle answer saves.
        RateLimiter::for('pmp-exam-question-batch', fn (Request $request) => Limit::perMinute(120)
            ->by((string) ($request->user()?->getAuthIdentifier() ?? $request->ip())));

        // Submitting an exam is idempotent; limit abusive retries per member and attempt,
        // without letting earlier attempts block a new submission.
        RateLimiter::for('pmp-exam-submit', function (Request $request): array {
            $member = (string) ($request->user()?->getAuthIdentifier() ?? $request->ip());

            return [
                Limit::perMinute(30)->by('pmp-exam-submit-attempt:'.$member.':'.$request->route('attempt')),
                Limit::perMinute(120)->by('pmp-exam-submit-member:'.$member),
            ];
        });
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        // Align registration, reset and account-password validation at 8 characters.
        Password::defaults(fn (): Password => Password::min(8));
    }
}
