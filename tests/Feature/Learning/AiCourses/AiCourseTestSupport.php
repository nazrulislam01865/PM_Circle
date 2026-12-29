<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\AI\Contracts\AiProvider;
use App\Domain\AI\Support\AiFailure;
use App\Models\AdminRole;
use App\Models\AiCourseDraft;
use App\Models\User;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/** Shared setup: a fake provider bound in the container, no stray HTTP, AI configured for the two course features. */
trait AiCourseTestSupport
{
    protected object $provider;

    protected function setUpAiCourses(bool $enabled = true): void
    {
        Http::preventStrayRequests();
        // Page components are built by the frontend pipeline; these tests assert the Inertia props only.
        $this->withoutVite();
        $this->withoutMiddleware(ThrottleRequests::class);
        config(['pm-ai.enabled' => true, 'pm-ai.editorial_enabled' => true, 'pm-ai.api_key' => 'test-key', 'pm-ai.allowed_models' => ['gpt-5-nano'],
            'pm-ai.global_daily_budget_usd' => 50, 'pm-ai.global_monthly_budget_usd' => 500, 'pm-ai.editorial_budget_usd' => 50, 'pm-ai.course_source_search' => false,
            'pmwaypoint.ai_courses_publish' => false]);
        DB::table('ai_features')->whereIn('code', ['course_outline', 'course_lesson_draft'])->update(['enabled' => $enabled, 'model' => 'gpt-5-nano']);
        DB::table('ai_model_prices')->insert(['model' => 'gpt-5-nano', 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0.1, 'output_usd_per_m' => 4, 'effective_from' => now()->subDay(), 'created_at' => now(), 'updated_at' => now()]);
        $this->provider = new class implements AiProvider
        {
            /** @var list<array{0: string, 1: array}> */
            public array $calls = [];

            public array $queue = [];

            public function generate(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
            {
                $this->calls[] = [$context['_ai_feature_code'], $context];
                $next = array_shift($this->queue) ?? throw new AiFailure('INVALID_PROVIDER_RESPONSE', 503);
                if ($next instanceof \Throwable) {
                    throw $next;
                }

                return ['id' => 'fake', 'model' => $model, 'result' => $next, 'input_tokens' => 400, 'cached_tokens' => 0, 'output_tokens' => 50];
            }
        };
        $this->app->instance(AiProvider::class, $this->provider);
    }

    protected function admin(?array $permissions = null): User
    {
        $role = $permissions === null ? AdminRole::query()->where('is_system', true)->sole() : AdminRole::create(['name' => 'Role '.Str::random(6), 'level' => 10, 'permissions' => $permissions]);

        return User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'admin_role_id' => $role->id]);
    }

    protected function member(): User
    {
        return User::factory()->create(['status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
    }

    /** @return array<string, mixed> */
    protected function brief(array $changes = []): array
    {
        return array_replace([
            'title' => 'Risk Registers for New PMs', 'topic' => 'Risk & Change', 'audience' => 'New project coordinators',
            'level' => 'Foundations', 'tier' => 'Free', 'language' => 'English', 'blurb' => 'Write and prioritise useful risk entries.',
            'goals' => "Identify project risks\nWrite a risk register entry\nPrioritise risks by impact", 'prerequisites' => '', 'context' => 'A fictional Dhaka warehouse',
            'tone' => 'Clear and practical', 'visual' => 'Only when useful', 'references' => '', 'constraints' => '',
            'mode' => 'ai', 'count' => 4, 'minutes' => 7,
        ], $changes);
    }

    protected function createDraft(User $user, array $changes = []): AiCourseDraft
    {
        $this->actingAs($user)->post('/pmwayadmin/learning/ai-courses', $this->brief($changes))->assertSessionHasNoErrors();

        return AiCourseDraft::query()->latest('id')->firstOrFail();
    }

    /** @return array{lessons: list<array{title: string, module: string, outcome: string, minutes: int}>} */
    protected function outline(int $count = 4): array
    {
        return [...$this->courseDetails(), 'lessons' => array_map(fn (int $i): array => ['title' => "Lesson $i: risk practice", 'module' => $i <= 2 ? 'Foundations' : 'Practice', 'outcome' => "Apply risk step $i", 'minutes' => 7], range(1, $count))];
    }

    /** Course page text of outline schema version 2. @return array<string, mixed> */
    protected function courseDetails(): array
    {
        return [
            'overview' => "Learn to spot risks early.\n\n### What you will practise\n- Naming causes\n- Scoring **impact**",
            'tags' => ['Risk management', 'risk management', '#Planning'],
            'faq' => [['question' => 'Who is this course for?', 'answer' => 'New project coordinators.'], ['question' => 'What should I know first?', 'answer' => 'Nothing special.']],
            'module_summaries' => [['module' => 'Foundations', 'summary' => 'What a risk is.'], ['module' => 'Practice', 'summary' => 'Apply it to a register.'], ['module' => 'Core lessons', 'summary' => 'Build a first register.']],
            'course_note' => 'The workplace examples are fictional.',
        ];
    }

    /** @return array<string, mixed> */
    protected function lessonResult(string $tag = 'A'): array
    {
        return [
            'module' => 'Foundations',
            'blocks' => [['title' => "Why risks matter $tag", 'text' => 'Risks are uncertain events.'], ['title' => 'Worked example', 'text' => 'A delayed supplier.']],
            'takeaways' => ['Name the cause', 'State the impact'],
            'prompt' => 'Write one risk entry for a delayed shipment.',
            'cue' => ['front' => 'What makes a risk entry useful?', 'back' => 'Cause, event and impact.'],
            'quiz' => ['q' => "Which entry is most useful? $tag", 'options' => ['Cause, event and impact', 'Only a title', 'A guess'], 'correct' => 0, 'why' => 'It names the cause, event and impact.'],
            'knowledge_checks' => $this->aiChecks(),
            'glossary' => [['term' => 'Risk', 'meaning' => 'An uncertain event that affects objectives.'], ['term' => 'Impact', 'meaning' => 'The effect if the risk happens.']],
            'scenario' => ['question' => 'Your supplier warns of a two-week delay. Write the risk entry.', 'answer' => 'Cause: supplier capacity. Event: late delivery. Impact: launch slips two weeks.'],
            'faq' => [['question' => 'Is every issue a risk?', 'answer' => 'No. An issue has already happened.'], ['question' => 'Who owns a risk?', 'answer' => 'The person best placed to act on it.']],
            'reading_heading' => 'Spot the risk before it spots you', 'example' => 'A Dhaka warehouse waits for one supplier.',
            'when_to_apply' => 'Use it at the start of planning.', 'reference_numbers' => [],
        ];
    }

    /** One valid knowledge check per course question type, in the model's answer shape. @return list<array<string, mixed>> */
    protected function aiChecks(): array
    {
        $none = ['A' => null, 'B' => null, 'C' => null, 'D' => null];

        return $this->withFeedback([
            ['kind' => 'question', 'difficulty' => 'Easy', 'question_type' => 'single_choice', 'prompt' => 'Which part of a risk entry names why it may happen?', 'scenario_text' => null,
                'options' => ['A' => 'Cause', 'B' => 'Owner', 'C' => 'Date', 'D' => 'Status'], 'correct_option' => 'A', 'explanation' => 'The cause explains why.'],
            ['kind' => 'scenario', 'difficulty' => 'Moderate', 'question_type' => 'multiple_choice', 'prompt' => 'Which two belong in the entry?', 'scenario_text' => 'A supplier warns of a delay.',
                'options' => ['A' => 'Cause', 'B' => 'Favourite colour', 'C' => 'Impact', 'D' => 'Lunch order'], 'correct_option' => 'A,C', 'explanation' => 'Cause and impact describe the risk.'],
            ['kind' => 'question', 'difficulty' => 'Easy', 'question_type' => 'true_false', 'prompt' => 'An issue has already happened.', 'scenario_text' => null,
                'options' => ['A' => 'True', 'B' => 'False', 'C' => null, 'D' => null], 'correct_option' => 'A', 'explanation' => 'Issues are current, risks are uncertain.'],
            ['kind' => 'question', 'difficulty' => 'Hard', 'question_type' => 'numeric', 'prompt' => 'Probability 0.5 times impact 4 days gives how many days of exposure?', 'scenario_text' => null,
                'options' => $none, 'correct_option' => '2', 'explanation' => '0.5 × 4 = 2.'],
            ['kind' => 'question', 'difficulty' => 'Moderate', 'question_type' => 'fill_blank', 'prompt' => 'The person who acts on a risk is the risk ____.', 'scenario_text' => null,
                'options' => $none, 'correct_option' => "owner\nrisk owner", 'explanation' => 'The owner acts on the risk.'],
        ]);
    }

    /** Adds the lesson schema version 3 fields of a check. @return list<array<string, mixed>> */
    protected function withFeedback(array $checks): array
    {
        return array_map(fn (array $check): array => $check + [
            'option_explanations' => array_map(fn (?string $option): ?string => $option === null || $option === '' ? null : "About $option.", $check['options']),
            'review_block' => 1,
        ], $checks);
    }

    /** One valid knowledge check in the lesson content PUT shape. @return array<string, mixed> */
    protected function contentCheck(array $changes = []): array
    {
        return array_replace(['kind' => 'question', 'difficulty' => 'Easy', 'question_type' => 'single_choice', 'prompt' => 'Which part names why a risk may happen?', 'scenario_text' => '',
            'options' => ['A' => 'Cause', 'B' => 'Owner', 'C' => 'Date', 'D' => 'Status'], 'correct_option' => 'A', 'explanation' => 'The cause explains why.'], $changes);
    }

    /** @return array<string, mixed> */
    protected function contentPayload(array $changes = []): array
    {
        return array_replace([
            'blocks' => [['title' => 'Context', 'text' => 'Specific reading text.']], 'takeaways' => "Point one\nPoint two",
            'prompt' => 'Practise on the warehouse example.', 'front' => 'Question?', 'back' => 'Answer.',
            'q' => 'Which option is correct?', 'a' => 'Correct answer', 'b' => 'Weaker answer', 'c' => 'Wrong answer', 'correct' => 0, 'why' => 'Because it is complete.',
            'knowledge_checks' => [$this->contentCheck()], 'glossary' => [['term' => 'Risk', 'meaning' => 'An uncertain event.']],
            'scenario' => ['question' => 'A supplier is late. What do you record?', 'answer' => 'Cause, event and impact.'], 'faq' => [['question' => 'Is an issue a risk?', 'answer' => 'No.']],
        ], $changes);
    }

    /** A draft with every lesson written, checked, reviewed and in review. */
    protected function reviewedDraft(User $admin, int $lessons = 2): AiCourseDraft
    {
        $draft = $this->createDraft($admin, ['mode' => 'manual', 'lessons' => array_map(fn (int $i): array => ['title' => "Planned lesson $i", 'module' => 'Core', 'outcome' => "Outcome $i", 'minutes' => 6], range(1, $lessons))]);
        foreach ($draft->lessons()->get() as $lesson) {
            $this->put("/pmwayadmin/learning/ai-courses/{$draft->id}/lessons/{$lesson->id}/content", $this->contentPayload(['q' => 'Question for '.$lesson->title]))->assertSessionHasNoErrors();
        }
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/checks")->assertSessionHasNoErrors();
        $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/submit")->assertSessionHasNoErrors();
        foreach ($draft->lessons()->get() as $lesson) {
            $this->post("/pmwayadmin/learning/ai-courses/{$draft->id}/lessons/{$lesson->id}/review")->assertSessionHasNoErrors();
        }

        return $draft->refresh();
    }
}
