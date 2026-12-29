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
        $this->assertSame(0, \App\Models\AiCourseLessonPicture::query()->count(), 'Pictures wait for the cover they have to match.');
        $this->post(route('admin.ai-courses.pictures.generate', $draft->id, false), ['mode' => 'missing'])->assertSessionHasNoErrors();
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

    public function test_lesson_pictures_follow_the_approved_cover_and_every_version_can_come_back(): void
    {
        $disk = \Illuminate\Support\Facades\Storage::fake('local');
        \Illuminate\Support\Facades\Queue::fake();
        $this->actingAs($admin = $this->admin());
        $webp = file_get_contents(base_path('tests/Fixtures/editorial-image-dimensions/1536x1024.webp'));
        $sent = [];
        Http::fake(function ($request) use (&$sent, $webp) {
            $sent[] = $request;
            // A trailing byte keeps each fake picture different, as the duplicate check requires.
            return Http::response(['data' => [['b64_json' => base64_encode($webp.str_repeat("\0", count($sent)))]], 'usage' => ['input_tokens' => 25, 'output_tokens' => 100]]);
        });
        $this->post(route('admin.ai.course-generation-settings.test', absolute: false), $this->form())->assertSessionHasNoErrors();
        $this->put(route('admin.ai.course-generation-settings.update', absolute: false), $this->form())->assertSessionHasNoErrors();
        $draft = app(\App\Domain\Learning\AiCourses\CourseBriefService::class)->create($admin, $this->brief(['mode' => 'manual', 'cover_prompt' => 'Ghibli style, a girl in a red scarf',
            'lessons' => [['title' => 'Plan', 'module' => 'M', 'outcome' => 'Explain a plan', 'minutes' => 5]]]));
        $lesson = $draft->lessons()->firstOrFail();
        $lesson->forceFill(['content' => ['blocks' => [['title' => 'Intro', 'text' => "Look:\n\n[picture] A wall plan"]]]])->save();
        $draft->forceFill(['stage' => 'lessons'])->save();
        $cover = function (array $data) use ($draft): string {
            $this->post(route('admin.ai-courses.cover.generate', $draft->id, false), $data)->assertSessionHasNoErrors();
            app()->call([new \App\Domain\Learning\AiCourses\Jobs\GenerateCourseCover($draft->id, $attempt = $draft->refresh()->cover_attempt), 'handle']);
            $this->assertSame(['ready', null], [$draft->refresh()->cover_status, $draft->cover_error_code]);

            return $attempt;
        };
        $first = $cover(['prompt' => 'Ghibli style, a girl in a red scarf']);
        $this->assertStringEndsWith('/images/generations', end($sent)->url());
        $this->assertSame(0, \App\Models\AiCourseLessonPicture::query()->count());
        $decide = route('admin.ai-courses.cover.decide', $draft->id, false);
        $this->post($decide, ['action' => 'approve', 'image' => (string) \Illuminate\Support\Str::uuid()])->assertSessionHasErrors('cover');
        $this->post($decide, ['action' => 'approve', 'image' => $first])->assertSessionHasNoErrors();

        // Approving the cover starts the waiting picture, with the cover attached.
        $run = function () use (&$lesson): array {
            $row = \App\Models\AiCourseLessonPicture::query()->latest('id')->firstOrFail();
            app()->call([new \App\Domain\Learning\AiCourses\Jobs\GenerateLessonPicture($row->id), 'handle']);
            $this->assertSame(['ready', null], [$row->refresh()->status, $row->error_code]);

            return \App\Domain\Learning\AiCourses\LessonPictures::forLesson($lesson->refresh())[0];
        };
        $made = $run();
        $data = fn (string $path): string => 'data:image/webp;base64,'.base64_encode($disk->get($path));
        $file = fn (string $name): string => \App\Domain\Learning\AiCourses\LessonPictures::directory($draft->id).'/'.$name;
        $this->assertStringEndsWith('/images/edits', end($sent)->url());
        $this->assertSame([['image_url' => $data("course-covers/drafts/{$draft->id}/{$first}.webp")]], end($sent)['images']);
        $this->assertStringContainsString('same faces', end($sent)['prompt']);
        $this->assertStringContainsString('put the same character in this scene', end($sent)['prompt']);
        $this->assertStringContainsString('a girl in a red scarf', end($sent)['prompt']);
        $this->assertTrue($made['matchesCover']);

        // An edit sends the picture itself first, then the cover.
        $url = route('admin.ai-courses.lessons.picture', [$draft->id, $lesson->id], false);
        $this->post($url, ['target' => $made['target'], 'change' => 'Make the wall green'])->assertSessionHasNoErrors();
        $edited = $run();
        $this->assertSame([$data($file($made['target'])), $data("course-covers/drafts/{$draft->id}/{$first}.webp")], array_column(end($sent)['images'], 'image_url'));
        $this->assertStringContainsString('Make the wall green', end($sent)['prompt']);
        $this->assertSame([[2, true, 'Make the wall green'], [1, false, null]], array_map(fn (array $v): array => [$v['number'], $v['current'], $v['change']], $edited['versions']));

        // Going back, rejecting, and coming back from a rejection cost nothing.
        $calls = count($sent);
        $back = route('admin.ai-courses.lessons.picture.restore', [$draft->id, $lesson->id], false);
        $this->post($back, ['target' => $edited['target'], 'version' => str_repeat('z', 40).'.webp'])->assertSessionHasErrors('picture');
        $this->post($back, ['target' => $edited['target'], 'version' => $made['target']])->assertSessionHasNoErrors();
        $this->assertStringContainsString($made['target'], $lesson->refresh()->content['blocks'][0]['text']);
        $visual = \App\Domain\Learning\AiCourses\LessonVisuals::forLesson($lesson)[0];
        $this->post(route('admin.ai-courses.lessons.visuals', [$draft->id, $lesson->id], false), ['action' => 'reject', 'visuals' => [$visual['id']]])->assertSessionHasNoErrors();
        $this->assertSame("Look:\n\n[picture] A wall plan", $lesson->refresh()->content['blocks'][0]['text']);
        $rejected = \App\Domain\Learning\AiCourses\LessonPictures::forLesson($lesson)[0];
        $this->assertSame(['rejected', 2, null], [$rejected['status'], count($rejected['versions']), $rejected['previewUrl']]);
        \App\Domain\Learning\AiCourses\LessonPictures::automaticAll($draft);
        $this->assertSame(2, \App\Models\AiCourseLessonPicture::query()->count(), 'A rejected picture is never made again by itself.');
        $this->post($back, ['target' => $rejected['target'], 'version' => $edited['target']])->assertSessionHasNoErrors();
        $this->assertStringContainsString($edited['target'], $lesson->refresh()->content['blocks'][0]['text']);

        // A new cover keeps the old one, and pictures of the old one can be remade together.
        $this->assertCount($calls, $sent);
        $second = $cover(['regenerate' => true, 'cover_version' => \App\Domain\Learning\AiCourses\CourseCoverAsset::version($draft), 'change' => 'Make it night']);
        $this->assertSame([$data("course-covers/drafts/{$draft->id}/{$first}.webp")], array_column(end($sent)['images'], 'image_url'));
        $this->assertFalse(\App\Domain\Learning\AiCourses\LessonPictures::forLesson($lesson->refresh())[0]['matchesCover']);
        $this->get(route('admin.ai-courses.cover.version', [$draft->id, $first], false))->assertOk();
        $this->post(route('admin.ai-courses.pictures.generate', $draft->id, false), ['mode' => 'match'])->assertSessionHasNoErrors();
        $this->assertTrue($run()['matchesCover']);
        $this->post($decide, ['action' => 'restore', 'image' => $first])->assertSessionHasNoErrors();
        $this->assertSame('ready', \App\Domain\Learning\AiCourses\CourseCoverWorkflow::state($draft->refresh()));
        $this->assertSame([[2, false], [1, true]], array_map(fn (array $v): array => [$v['number'], $v['current']], \App\Domain\Learning\AiCourses\CourseCoverHistory::present($draft)));
        $this->assertNotSame($first, $second);
        $this->actingAs(\App\Models\User::factory()->create())->post($decide, ['action' => 'restore', 'image' => $second])->assertForbidden();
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
