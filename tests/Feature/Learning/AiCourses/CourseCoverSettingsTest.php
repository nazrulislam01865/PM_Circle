<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\AI\Services\EditorialImageConnection;
use App\Domain\Learning\AiCourses\CourseCoverSettings;
use App\Models\AiCourseSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class CourseCoverSettingsTest extends TestCase
{
    use AiCourseTestSupport, RefreshDatabase;

    private const MODEL = 'gpt-image-course-test';

    private int $key;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
        $id = DB::table('ai_workspace_providers')->where('adapter', 'openai')->where('status', 'Active')->value('id');
        $this->key = DB::table('ai_workspace_credentials')->insertGetId([
            'slot' => 'api_key', 'name' => 'Cover QA key', 'enabled' => true, 'provider_id' => $id,
            'secret_encrypted' => Crypt::encryptString('fake-course-image-only'), 'suffix' => 'only', 'revision' => 1,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('ai_workspace_models')->insert(['code' => self::MODEL, 'name' => 'QA image', 'enabled' => true, 'capability' => 'Image generation', 'availability' => 'Active', 'created_at' => now(), 'updated_at' => now()]);
        DB::table('ai_model_prices')->insert(['model' => self::MODEL, 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0, 'output_usd_per_m' => 5, 'effective_from' => now()->subDay(), 'created_at' => now(), 'updated_at' => now()]);
    }

    private function form(array $changes = []): array
    {
        return array_replace(['scope' => 'course_cover', 'cover_enabled' => true, 'cover_model' => self::MODEL,
            'cover_credential_id' => $this->key, 'cover_size' => '1536x1024', 'cover_guidance' => 'Use an editorial style.'], $changes);
    }

    public function test_exact_image_must_be_verified_and_saved_independently_of_editorial_and_text_routes(): void
    {
        $this->actingAs($this->admin());
        $before = (array) DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->first();
        $text = DB::table('ai_features')->whereIn('code', ['course_outline','course_lesson_draft'])->orderBy('code')->get()->toJson();
        $png = file_get_contents(base_path('tests/Fixtures/editorial-image-dimensions/1536x1024.webp'));
        Http::fake(['*/images/generations' => Http::response(['data' => [['b64_json'=>base64_encode($png)]], 'usage' => ['input_tokens' => 25, 'output_tokens' => 100]])]);
        $this->get(route('admin.ai.course-assistant-settings.index', absolute: false))->assertOk()->assertInertia(fn (Assert $p) => $p->where('courseGeneration.cover.status', 'Off')->has('courseGeneration.cover.models')->has('courseGeneration.cover.credentials'))->assertDontSee('fake-course-image-only');
        $this->put(route('admin.ai.course-generation-settings.update', absolute: false), $this->form())->assertSessionHasErrors('cover_model');
        $this->post(route('admin.ai.course-generation-settings.test', absolute: false), $this->form())->assertSessionHasNoErrors();
        $this->assertDatabaseHas('ai_requests', ['subject_type' => CourseCoverSettings::TEST_SUBJECT, 'feature_code' => 'course_outline', 'status' => 'completed', 'credential_ref' => 'credential:'.$this->key, 'model' => self::MODEL, 'user_id' => null]);
        $this->assertFalse(AiCourseSettings::current()->cover_enabled, 'A probe alone must not change the route.');
        $this->put(route('admin.ai.course-generation-settings.update', absolute: false), $this->form(['cover_size'=>'1024x1024']))->assertSessionHasErrors('cover_model');
        $this->put(route('admin.ai.course-generation-settings.update', absolute: false), $this->form())->assertSessionHasNoErrors();
        $this->assertTrue(app(CourseCoverSettings::class)->configuration()['configured']);
        $this->assertEquals($before, (array) DB::table('ai_workspace_slots')->where('slot', EditorialImageConnection::SLOT)->first());
        $this->assertSame($text, DB::table('ai_features')->whereIn('code', ['course_outline','course_lesson_draft'])->orderBy('code')->get()->toJson());
        DB::table('ai_workspace_credentials')->where('id', $this->key)->increment('revision');
        $this->assertFalse(app(CourseCoverSettings::class)->configuration()['configured']);
        $this->put(route('admin.ai.course-generation-settings.update', absolute: false), $this->form())->assertSessionHasErrors('cover_model');
        $this->put(route('admin.ai.course-generation-settings.update', absolute: false), $this->form(['cover_enabled'=>false]))->assertSessionHasNoErrors();
        $this->assertFalse(AiCourseSettings::current()->cover_enabled);
        Http::assertSentCount(1);
        Http::assertSent(fn ($r) => $r->hasHeader('Authorization', 'Bearer fake-course-image-only') && $r['model'] === self::MODEL && $r['size'] === '1536x1024');
    }

    public function test_a_lesson_picture_uses_the_same_connection_and_lands_in_the_lesson(): void
    {
        \Illuminate\Support\Facades\Storage::fake('local');
        \Illuminate\Support\Facades\Queue::fake();
        $this->actingAs($admin = $this->admin());
        $webp = file_get_contents(base_path('tests/Fixtures/editorial-image-dimensions/1536x1024.webp'));
        $calls = 0;
        Http::fake(['*/images/generations' => function () use (&$calls, $webp) {
            return ++$calls === 3 ? Http::response(['error' => ['message' => 'quota']], 429)
                : Http::response(['data' => [['b64_json' => base64_encode($webp)]], 'usage' => ['input_tokens' => 25, 'output_tokens' => 100]]);
        }]);
        $this->post(route('admin.ai.course-generation-settings.test', absolute: false), $this->form())->assertSessionHasNoErrors();
        $this->put(route('admin.ai.course-generation-settings.update', absolute: false), $this->form())->assertSessionHasNoErrors();
        $draft = \App\Models\AiCourseDraft::query()->create(['uuid' => (string) \Illuminate\Support\Str::uuid(), 'created_by' => $admin->id, 'title' => 'Risk', 'topic' => 'Risk', 'tier' => 'Free', 'level' => 'Beginner',
            'audience' => 'New managers', 'blurb' => 'About risk', 'brief' => [], 'stage' => 'lessons', 'step' => 3]);
        $lesson = $draft->lessons()->create(['position' => 1, 'uid' => (string) \Illuminate\Support\Str::uuid(), 'title' => 'One', 'module' => 'M', 'outcome' => 'Explain risk', 'minutes' => 5, 'seed' => 'ai',
            'content' => ['blocks' => [['title' => 'Intro', 'text' => '[picture] A wall plan']]]]);
        \App\Domain\Learning\AiCourses\LessonPictures::automatic($draft, $lesson);
        $row = \App\Models\AiCourseLessonPicture::query()->firstOrFail();
        $run = fn (int $id) => app()->call([new \App\Domain\Learning\AiCourses\Jobs\GenerateLessonPicture($id), 'handle']);
        $run($row->id);
        $run($row->id);
        $this->assertSame(['ready', null], [$row->refresh()->status, $row->error_code]);
        $this->assertSame(2, $calls, 'A repeated delivery never pays twice.');
        $this->assertStringContainsString($row->filename, $lesson->refresh()->content['blocks'][0]['text']);
        $shown = \App\Domain\Learning\AiCourses\LessonPictures::forLesson($lesson)[0];
        $this->assertSame(['ready', 125], [$shown['status'], $shown['usage']['inputTokens'] + $shown['usage']['outputTokens']]);
        // A failed replacement keeps the current picture and explains why.
        $this->post(route('admin.ai-courses.lessons.picture', [$draft->id, $lesson->id], false), ['target' => $row->filename, 'description' => 'Another plan'])->assertSessionHasNoErrors();
        $run((int) \App\Models\AiCourseLessonPicture::query()->max('id'));
        $this->assertStringContainsString($row->filename, $lesson->refresh()->content['blocks'][0]['text']);
        $shown = \App\Domain\Learning\AiCourses\LessonPictures::forLesson($lesson)[0];
        $this->assertSame('failed', $shown['status']);
        $this->assertNotNull($shown['previewUrl']);
        Http::assertSent(fn ($request) => str_contains((string) $request['prompt'], 'A wall plan'));
    }

    public function test_misconfigured_models_keys_sizes_and_unauthorized_staff_never_spend(): void
    {
        Http::fake();
        $this->actingAs($this->admin(['courses.view', 'courses.manage']))->post(route('admin.ai.course-generation-settings.test', absolute: false), $this->form())->assertForbidden();
        $this->put(route('admin.ai.course-generation-settings.update', absolute: false), $this->form())->assertForbidden();
        $this->actingAs($this->admin());
        $this->post(route('admin.ai.course-generation-settings.test', absolute: false), $this->form(['cover_size' => '1200x12']))->assertSessionHasErrors('cover_size');
        $this->post(route('admin.ai.course-generation-settings.test', absolute: false), $this->form(['cover_model' => 'gpt-5-nano']))->assertSessionHasErrors('cover_model');
        DB::table('ai_workspace_credentials')->where('id', $this->key)->update(['enabled'=>false]);
        $this->post(route('admin.ai.course-generation-settings.test', absolute: false), $this->form())->assertSessionHasErrors('cover_credential_id');
        Http::assertNothingSent();
    }
}
