<?php

namespace App\Domain\Learning\AiCourses;

use App\Domain\AI\Services\AiAdminAccess;
use App\Domain\AI\Services\AiCredentialDiagnostic;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiRuntimeSettings;
use App\Domain\AI\Support\AiFailure;
use App\Models\AiCourseSettings;
use Illuminate\Support\Carbon;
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
            'enabled' => (bool) ($feature->enabled ?? false), 'model' => $model,
            'models' => array_map(fn (string $value): array => ['value' => $value, 'label' => $value], $this->models()),
            'gatewayEnabled' => (bool) config('pm-ai.enabled'), 'providerConfigured' => $this->providerConfigured($model),
            'connection' => $this->connection(),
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
        $model = trim((string) ($data['model'] ?? ''));
        $enabled = (bool) $data['enabled'];
        if ($enabled && $model === '') {
            throw ValidationException::withMessages(['model' => 'Choose a model before switching course generation on.']);
        }
        if ($model !== '' && ! in_array($model, $this->models(), true)) {
            throw ValidationException::withMessages(['model' => 'Choose an approved, priced model that works with the provider configured in AI Setup.']);
        }
        DB::transaction(function () use ($data, $actor, $access, $model, $enabled): void {
            $rows = DB::table('ai_features')->whereIn('code', AiFeatureCatalog::COURSE_AUTHORING)->orderBy('code')->lockForUpdate()->get()->keyBy('code');
            if ($rows->count() !== count(AiFeatureCatalog::COURSE_AUTHORING)) {
                throw ValidationException::withMessages(['enabled' => 'Run the AI course migrations first.']);
            }
            foreach ($rows as $code => $row) {
                if ($enabled && ! DB::table('ai_prompt_versions')->where('feature_code', $code)->where('version', $row->prompt_version)->whereNotNull('published_at')->exists()) {
                    throw ValidationException::withMessages(['enabled' => 'Publish the course generation prompts before switching generation on.']);
                }
            }
            foreach ($rows as $row) {
                $values = ['enabled' => $enabled, 'model' => $model];
                if ((bool) $row->enabled === $enabled && (string) $row->model === $model) {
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
     * One small metered outline request through CourseAi (the path real jobs use). The newest test or job
     * request for the saved model is what `connection` reports.
     *
     * @return int tokens used
     */
    public function test(): int
    {
        try {
            return $this->ai->call(AiFeatureCatalog::COURSE_OUTLINE, self::TEST_SAMPLE, null)['tokens'];
        } catch (AiFailure $failure) {
            throw ValidationException::withMessages(['course_generation' => self::message($failure->safeCode)]);
        }
    }

    /**
     * Connection for Courses → AI settings and the course Workspace. Paused when the gateway, switch, model,
     * price or provider is missing; otherwise the newest finished request for the saved model decides.
     *
     * @return array{status: string, message: string|null, testedAt: string|null}
     */
    public function connection(): array
    {
        foreach ([false, true] as $requireEnabled) {
            foreach (AiFeatureCatalog::COURSE_AUTHORING as $code) {
                if ($paused = CourseAi::paused($code, $requireEnabled)) {
                    return ['status' => 'Paused', 'message' => self::message($paused), 'testedAt' => null];
                }
            }
        }
        $model = (string) ($this->feature()->model ?? '');
        $last = DB::table('ai_requests')->whereIn('feature_code', AiFeatureCatalog::COURSE_AUTHORING)->whereIn('subject_type', [CourseAi::TEST_SUBJECT, 'ai_course_job'])
            ->where('model', $model)->where('status', '!=', 'running')->orderByDesc('id')->first(['status', 'error_code', 'updated_at']);
        if (! $last) {
            return ['status' => 'Not tested', 'message' => "Not tested yet with $model. Run a connection test.", 'testedAt' => null];
        }
        $testedAt = $last->updated_at ? Carbon::parse($last->updated_at)->toIso8601String() : null;
        if ($last->status === 'completed') {
            return ['status' => 'Ready', 'message' => "The provider last answered correctly with $model.", 'testedAt' => $testedAt];
        }
        $code = $last->status === 'provider_status_unknown' ? 'PROVIDER_STATUS_UNKNOWN' : (string) ($last->error_code ?: 'PROVIDER_UNAVAILABLE');

        return ['status' => 'Needs attention', 'message' => 'The last request failed. '.self::message($code), 'testedAt' => $testedAt];
    }

    public static function message(string $code): string
    {
        return match ($code) {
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
            return $this->routing->configured($code, AiFeatureRouting::slot($code, $provider));
        } catch (AiFailure) {
            return false;
        }
    }
}
