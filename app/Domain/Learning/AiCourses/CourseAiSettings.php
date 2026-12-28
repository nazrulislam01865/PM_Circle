<?php

namespace App\Domain\Learning\AiCourses;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiCredentialDiagnostic;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiRuntimeSettings;
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Support\AiHttp;
use App\Models\AiCourseSettings;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Course generation configuration on Courses → AI settings. It edits the same two ai_features rows as
 * AI Setup (course_outline and course_lesson_draft), always together, using the provider and API key
 * configured in AI Setup → Provider & API.
 */
final class CourseAiSettings
{
    public const SETUP_HREF = '/admin/ai/course-assistant-settings#course-generation';

    public const AI_SETUP_HREF = '/admin/ai/workspace/providers';

    /** A fixed one-lesson outline request: no course data is sent or stored. */
    private const TEST_SAMPLE = [
        'course' => [
            'title' => 'Connection test course', 'topic' => 'Planning & Scheduling', 'audience' => 'New project coordinators', 'level' => 'Foundations',
            'description' => 'A sample brief used only to test the AI connection.', 'language' => 'English', 'learning_outcomes' => ['List the main tasks of a small project'],
            'prerequisites' => '', 'work_context' => '', 'teaching_style' => 'Clear and practical', 'visual_direction' => 'Only when useful', 'reference_notes' => [], 'must_cover_or_avoid' => '',
        ],
        'requested_lessons' => 1, 'target_minutes' => 5,
    ];

    public function __construct(private readonly AiFeatureRouting $routing, private readonly CourseAi $ai) {}

    /** @return array<string, mixed> the CourseAssistantSettings `courseGeneration` prop */
    public function props(): array
    {
        $feature = $this->feature();
        $settings = AiCourseSettings::current();
        $model = (string) ($feature->model ?? '');

        return [
            'enabled' => (bool) ($feature->enabled ?? false) && DB::table('ai_features')->where('code', AiFeatureCatalog::COURSE_OUTLINE)->where('enabled', true)->exists(), 'model' => $model,
            'models' => array_map(fn (string $value): array => ['value' => $value, 'label' => $value], $this->models()),
            'gatewayEnabled' => (bool) config('pm-ai.enabled'), 'providerConfigured' => $this->providerConfigured($model),
            'connection' => $this->connection(requireEnabled: false),
            'cover' => app(CourseCoverSettings::class)->props($settings),
            'maxLessons' => $settings->max_lessons, 'maxTokens' => $settings->max_tokens, 'retries' => $settings->retries,
            'timeoutSeconds' => (int) config('pm-ai.course_authoring_timeout_seconds', 50), 'aiSetupHref' => self::AI_SETUP_HREF,
        ];
    }

    /**
     * Allowlisted models with a current price that both course features can use with a provider that has a credential.
     * The saved model is listed only when it still qualifies.
     *
     * @return list<string>
     */
    public function models(): array
    {
        $models = [];
        foreach (app(AiRuntimeSettings::class)->allowedModels() as $model) {
            if (! is_string($model) || $model === '' || AiFeatureRouting::price($model) === null) {
                continue;
            }
            foreach (AiFeatureCatalog::COURSE_AUTHORING as $code) {
                $provider = AiFeatureRouting::primaryProvider($code, $model);
                if (! $this->routing->compatible($code, $provider, $model) || ! $this->configured($code, $provider)) {
                    continue 2;
                }
            }
            $models[] = $model;
        }

        return array_values(array_unique($models));
    }

    /**
     * Save enabled, model and the generation limits. Both course features always share one setting.
     *
     * @param  array{enabled: bool, model?: string|null, max_lessons: int, max_tokens: int, retries: int}  $data
     */
    public function save(array $data, int $actor, AiAdminAccess $access): void
    {
        $centralRoute = array_key_exists('expected_model', $data);
        $model = trim((string) ($centralRoute ? $data['expected_model'] : ($data['model'] ?? '')));
        $enabled = (bool) $data['enabled'];
        if ($enabled && $model === '') {
            throw ValidationException::withMessages(['model' => 'Choose a model before switching course generation on.']);
        }
        if ($model !== '' && (! $centralRoute || $enabled) && ! in_array($model, $this->models(), true)) {
            throw ValidationException::withMessages(['model' => 'Choose an approved, priced model that works with the provider configured in AI Setup.']);
        }
        DB::transaction(function () use ($data, $actor, $access, $model, $enabled, $centralRoute): void {
            $rows = DB::table('ai_features')->whereIn('code', AiFeatureCatalog::COURSE_AUTHORING)->orderBy('code')->lockForUpdate()->get()->keyBy('code');
            if ($rows->count() !== count(AiFeatureCatalog::COURSE_AUTHORING)) {
                throw ValidationException::withMessages(['enabled' => 'Run the AI course migrations first.']);
            }
            if ($centralRoute) {
                if ((string) $rows->get(AiFeatureCatalog::COURSE_LESSON)->model !== $model) {
                    throw ValidationException::withMessages(['model' => 'The saved generation connection changed. Reload before saving settings.']);
                }
                if ($enabled && ! $this->aligned()) throw ValidationException::withMessages(['model' => self::message('COURSE_CONNECTION_MISMATCH')]);
            }
            foreach ($rows as $code => $row) {
                if ($enabled && ! DB::table('ai_prompt_versions')->where('feature_code', $code)->where('version', $row->prompt_version)->whereNotNull('published_at')->exists()) {
                    throw ValidationException::withMessages(['enabled' => 'Publish the course generation prompts before switching generation on.']);
                }
            }
            foreach ($rows as $row) {
                $values = ['enabled' => $enabled, ...($centralRoute ? [] : ['model' => $model])];
                if ((bool) $row->enabled === $enabled && ($centralRoute || (string) $row->model === $model)) {
                    continue;
                }
                DB::table('ai_features')->where('id', $row->id)->update([...$values, 'updated_at' => now()]);
                $access->audit($actor, $enabled && ! $row->enabled ? 'course_generation.enable' : 'course_generation.settings.update', 'ai_features', (int) $row->id,
                    ['enabled' => (bool) $row->enabled, 'model' => (string) $row->model], $values, 'Course generation settings saved on Courses → AI settings');
            }
            AiCourseSettings::current()->forceFill(['max_lessons' => $data['max_lessons'], 'max_tokens' => $data['max_tokens'], 'retries' => $data['retries'], 'updated_by' => $actor])->save();
        }, 3);
        $this->routing->forget();
    }

    /**
     * One metered synthetic request for the explicitly selected stage; never creates a course or retries with a backup.
     *
     * @return int tokens used
     */
    public function test(string $stage = AiFeatureCatalog::COURSE_OUTLINE): int
    {
        try {
            if (! $this->aligned()) throw new AiFailure('COURSE_CONNECTION_MISMATCH', 422);
            $context = match ($stage) {
                AiFeatureCatalog::COURSE_OUTLINE => self::TEST_SAMPLE,
                AiFeatureCatalog::COURSE_LESSON => [
                    'course' => self::TEST_SAMPLE['course'],
                    'lesson' => ['title' => 'Identify schedule dependencies', 'module' => 'Planning', 'outcome' => 'Identify one dependency.', 'minutes' => 5],
                    'knowledge_check_rules' => CourseKnowledgeChecks::modelRules(),
                ],
                default => throw new AiFailure('FEATURE_UNAVAILABLE', 422),
            };
            $lock = Cache::lock('pm:course-authoring:diagnostic:'.$stage, 300);
            if (! $lock->get()) throw ValidationException::withMessages(['course_generation' => 'A test of this operation is already running. Wait for the result before testing again.']);
            try {
                return $this->ai->call($stage, $context, null)['tokens'];
            } finally { $lock->release(); }
        } catch (AiFailure $failure) {
            $field = (string) ($failure->details['field'] ?? '');
            $part = $field === '' ? '' : ' Part that failed: '.str_replace('_', ' ', $field).'.';
            throw ValidationException::withMessages(['course_generation' => self::message($failure->safeCode).$part]);
        }
    }

    /**
     * Connection for Courses → AI settings and the course Workspace. Paused when the gateway, switch, model,
     * price or provider is missing; otherwise the newest finished request for the saved model decides.
     *
     * @return array{status: string, message: string|null, testedAt: string|null}
     */
    public function connection(bool $requireEnabled = true): array
    {
        foreach ($requireEnabled ? [false, true] : [false] as $checkSwitch) {
            foreach (AiFeatureCatalog::COURSE_AUTHORING as $code) {
                if ($paused = CourseAi::paused($code, $checkSwitch)) {
                    return ['status' => 'Paused', 'message' => self::message($paused), 'testedAt' => null];
                }
            }
        }
        if (! $this->aligned()) {
            return ['status' => 'Paused', 'message' => self::message('COURSE_CONNECTION_MISMATCH'), 'testedAt' => null];
        }
        $model = (string) ($this->feature()->model ?? '');
        $provider = AiFeatureRouting::primaryProvider(AiFeatureCatalog::COURSE_OUTLINE, $model);
        $slot = AiFeatureRouting::slot(AiFeatureCatalog::COURSE_OUTLINE, $provider);
        $account = $this->routing->primaryAccounting(AiFeatureCatalog::COURSE_OUTLINE, $slot);
        if (! $account) return ['status' => 'Paused', 'message' => self::message('PROVIDER_NOT_CONFIGURED'), 'testedAt' => null];
        // The actual saved primary route, not an earlier credential or a successful backup.
        $secret = $this->routing->primarySecret(AiFeatureCatalog::COURSE_OUTLINE, $slot);
        if (! $secret) return ['status' => 'Paused', 'message' => self::message('PROVIDER_NOT_CONFIGURED'), 'testedAt' => null];
        $block = AiHttp::status(AiHttp::endpoint($provider, $model), $secret, $model);
        if ($block) return ['status' => 'Needs attention', 'message' => self::message($block['code']).' Retest the saved generation connection after any active cooldown.', 'testedAt' => null];
        $lastQuery = DB::table('ai_requests')->whereNull('user_id')->whereIn('feature_code', AiFeatureCatalog::COURSE_AUTHORING)->whereIn('subject_type', [CourseAi::TEST_SUBJECT, 'ai_course_job'])
            ->where('provider', $provider)->where('credential_ref', $account['ref'])->where('model', $model)->where('status', '!=', 'running');
        // Ledger rows from before exact configuration tracking cannot prove a rotated key still works.
        $lastQuery->where('client_key', CourseAi::connectionFingerprint($provider, $model, $account['ref'], $secret));
        // A later outline success must never hide a failed lesson call (or vice versa).
        $latest = collect(AiFeatureCatalog::COURSE_AUTHORING)->mapWithKeys(fn ($code) => [$code => (clone $lastQuery)->where('feature_code', $code)
            ->orderByDesc('id')->first(['feature_code', 'status', 'error_code', 'updated_at'])])->filter();
        if ($latest->isEmpty()) {
            return ['status' => 'Not tested', 'message' => "Not tested yet with $model. Run a connection test.", 'testedAt' => null];
        }
        $failed = $latest->first(fn ($row) => $row->status !== 'completed');
        $last = $failed ?? $latest->sortByDesc('updated_at')->first();
        $testedAt = $last->updated_at ? Carbon::parse($last->updated_at)->toIso8601String() : null;
        if (! $failed) {
            $verified = $latest->count() === 2 ? 'Outline and lesson responses verified.' : ($latest->has(AiFeatureCatalog::COURSE_OUTLINE)
                ? 'Outline response verified; lesson generation has not yet been verified with this connection.' : 'Lesson response verified; outline generation has not yet been verified with this connection.');
            return ['status' => $latest->count() === 2 ? 'Ready' : 'Partially tested', 'message' => "Saved primary model: $model. $verified", 'testedAt' => $testedAt];
        }
        $code = $last->status === 'provider_status_unknown' ? 'PROVIDER_STATUS_UNKNOWN' : (string) ($last->error_code ?: 'PROVIDER_UNAVAILABLE');
        $label = $last->feature_code === AiFeatureCatalog::COURSE_OUTLINE ? 'Outline' : 'Lesson drafting';
        return ['status' => 'Needs attention', 'message' => $label.' last request failed. '.self::message($code), 'testedAt' => $testedAt];
    }

    public static function message(string $code): string
    {
        return match ($code) {
            'COURSE_CONNECTION_MISMATCH' => 'Outline and lesson generation have different saved primary connections. Synchronize them in Course generation provider connection.',
            'AI_DISABLED' => 'The AI gateway is switched off for this site (PM_AI_ENABLED).',
            'FEATURE_DISABLED' => 'Course generation is switched off. Choose a model and switch it on.',
            'MODEL_NOT_CONFIGURED' => 'Choose a model for course generation.',
            'MODEL_NOT_ALLOWLISTED' => 'The saved model is not approved for course generation with the configured provider.',
            'MODEL_PRICE_NOT_CONFIGURED' => 'The saved model has no current price. Add its price in AI Setup.',
            'PROVIDER_NOT_CONFIGURED' => 'No API key is configured for this model’s provider. Add one in AI Setup → Provider & API.',
            'PROMPT_NOT_PUBLISHED' => 'The course generation prompt is not published.',
            'INVALID_AI_RESPONSE' => 'The provider answered, but not in the required course format.',
            'LIMIT_EXCEEDED' => 'The job is above the lesson or token limits in the course generation settings.',
            'JOB_STALLED' => 'The job stopped making progress (the queue worker may have stopped). Retry the job; lessons already drafted are kept.',
            'JOB_INTERRUPTED' => 'The queue worker stopped this job before it finished. Lessons already drafted are kept; draft the missing lessons again.',
            'OUTLINE_EXISTS' => 'Lessons were added while the outline was generating, so the outline was not applied.',
            default => AiCredentialDiagnostic::message($code),
        };
    }

    private function aligned(): bool
    {
        $models = DB::table('ai_features')->whereIn('code', AiFeatureCatalog::COURSE_AUTHORING)->pluck('model', 'code');
        $a = $this->routing->route(AiFeatureCatalog::COURSE_OUTLINE)?->primary_credential_id;
        $b = $this->routing->route(AiFeatureCatalog::COURSE_LESSON)?->primary_credential_id;
        return $models->count() === 2 && $models->get(AiFeatureCatalog::COURSE_OUTLINE) === $models->get(AiFeatureCatalog::COURSE_LESSON)
            && (string) $a === (string) $b;
    }

    private function feature(): ?object
    {
        return DB::table('ai_features')->where('code', AiFeatureCatalog::COURSE_LESSON)->first(['enabled', 'model']);
    }

    private function providerConfigured(string $model): bool
    {
        if ($model !== '') {
            return $this->configured(AiFeatureCatalog::COURSE_LESSON, AiFeatureRouting::primaryProvider(AiFeatureCatalog::COURSE_LESSON, $model));
        }

        return $this->models() !== [];
    }

    private function configured(string $code, string $provider): bool
    {
        try {
            return $this->routing->primaryConfigured($code, AiFeatureRouting::slot($code, $provider));
        } catch (AiFailure) {
            return false;
        }
    }
}
