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
