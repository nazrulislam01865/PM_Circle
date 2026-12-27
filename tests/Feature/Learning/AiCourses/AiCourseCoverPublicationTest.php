<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Domain\Learning\AiCourses\CourseCoverAsset;
use App\Domain\Learning\AiCourses\CourseCoverWorkflow;
use App\Domain\Learning\AiCourses\Jobs\GenerateCourseCover;
use App\Models\AiCourseDraft;
use App\Models\AiCourseSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class AiCourseCoverPublicationTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    private const IMAGE = 'UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoQAAgAAUAmJaACdLoB+AADsAD+8ut//NgVzXPv9//S4P0uD9Lg/9KQAAA=';
    private const OTHER_IMAGE = 'UklGRjoAAABXRUJQVlA4IC4AAACQAQCdASoQAAgAAUAmJaACdLoAA5gA/vtV4/+lwf/S4P/pcH/pcH8bss4bpAAA';

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
        Storage::fake('local');
        Storage::fake('public');
        config(['pmwaypoint.ai_courses_publish' => true]);
    }

    private function ready(AiCourseDraft $draft): void
    {
        $path = 'course-covers/drafts/'.$draft->id.'/'.Str::uuid().'.webp';
        Storage::disk('local')->put($path, base64_decode(self::IMAGE));
        $draft->forceFill(['cover_required' => true, 'cover_status' => 'ready', 'cover_source_hash' => CourseCoverWorkflow::fingerprint($draft),
            'cover_image_path' => $path, 'cover_attempt' => (string) Str::uuid()])->save();
    }

    private function link(AiCourseDraft $draft, string $suffix): string
    {
        return route('admin.ai-courses.'.$suffix, $draft, false);
    }

    private function approval(AiCourseDraft $draft): array
    {
        return ['confirm_facts' => true, 'confirm_learner' => true, 'cover_version' => CourseCoverAsset::version($draft)];
    }

    public function test_private_preview_uses_course_permission_and_draft_scoped_webp_bytes_only(): void
    {
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin, 1);
        $this->ready($draft);
        $url = $this->link($draft, 'cover.preview');
        $this->actingAs($this->member())->get($url)->assertForbidden();
        $viewer = $this->admin(['courses.view']);
        $this->actingAs($viewer)->get($url)->assertOk()->assertHeader('Content-Type', 'image/webp')->assertHeader('X-Content-Type-Options', 'nosniff')->assertContent(base64_decode(self::IMAGE));
        $this->assertStringContainsString('no-store', $this->get($url)->headers->get('Cache-Control'));
        $this->get($this->link($draft, 'workspace'))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('draft.cover.status', 'ready')->where('draft.cover.canGenerate', false)->where('draft.cover.setupHref', null)
            ->where('draft.cover.previewUrl', $url.'?v='.CourseCoverAsset::version($draft)));
        $this->get($url.'?v=outdated')->assertNotFound();
        $this->post($this->link($draft, 'cover.generate'))->assertForbidden();
        $author = $this->admin(['courses.view', 'courses.create', 'courses.edit_own']);
        $this->actingAs($author)->post($this->link($draft, 'cover.generate'))->assertForbidden();
        $this->actingAs($admin);
        $other = $this->createDraft($admin);
        $this->ready($other);
        $draft->forceFill(['cover_image_path' => $other->cover_image_path])->save();
        $this->get($url)->assertNotFound();
        $this->ready($draft);
        Storage::disk('local')->put($draft->cover_image_path, '<html>not a WebP</html>');
        $this->get($url)->assertNotFound();
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_regeneration_from_an_old_open_tab_cannot_spend_against_the_new_ready_cover(): void
    {
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin, 1);
        $this->ready($draft);
        $outdated = CourseCoverAsset::version($draft);
        $this->ready($draft);
        $current = CourseCoverAsset::version($draft);
        AiCourseSettings::current()->forceFill(['cover_enabled' => true])->save();
        Queue::fake();
        $this->post($this->link($draft, 'cover.generate'), ['regenerate' => true, 'cover_version' => $outdated])->assertSessionHasErrors('cover');
        $this->assertSame('ready', $draft->refresh()->cover_status);
        Queue::assertNotPushed(GenerateCourseCover::class);
        $this->post($this->link($draft, 'cover.generate'), ['regenerate' => true, 'cover_version' => $current])->assertSessionHasNoErrors();
        $this->assertSame('queued', $draft->refresh()->cover_status);
    }

    public function test_required_cover_is_reviewed_by_version_and_only_published_after_approval(): void
    {
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin, 1);
        $draft->forceFill(['cover_required' => true])->save();
        $this->post($this->link($draft, 'approve'), $this->approval($draft))->assertSessionHasErrors('approve');
        $this->ready($draft);
        $original = $this->approval($draft);
        $this->ready($draft); // Same brief, deliberately different render attempt.
        $this->post($this->link($draft, 'approve'), $original)->assertSessionHasErrors('approve');
        $this->post($this->link($draft, 'approve'), $this->approval($draft))->assertSessionHasNoErrors();
        $this->assertSame([], Storage::disk('public')->allFiles());
        // Rerunning unchanged QA must not invalidate the cover approval.
        $this->post($this->link($draft, 'checks.run'))->assertSessionHasNoErrors();
        Storage::disk('local')->put($draft->cover_image_path, base64_decode(self::OTHER_IMAGE));
        $this->post($this->link($draft, 'publish'))->assertSessionHasErrors('publish');
        $this->assertNull($draft->refresh()->learning_course_id);
        Storage::disk('local')->put($draft->cover_image_path, base64_decode(self::IMAGE));
        $this->post($this->link($draft, 'publish'))->assertSessionHasNoErrors();
        $draft->refresh();
        $course = $draft->learningCourse()->firstOrFail();
        $this->assertStringStartsWith(CourseCoverAsset::RELEASE_DIRECTORY, $course->cover_path);
        $this->assertSame(base64_decode(self::IMAGE), Storage::disk('public')->get($course->cover_path));
        $this->assertSame($course->cover_path, $draft->releases()->sole()->snapshot['cover_path']);
        $this->assertSame(Storage::disk('public')->url($course->cover_path), $course->catalogData()['coverUrl']);
        $this->assertNotSame($draft->cover_image_path, $course->cover_path);
        $this->get(route('learning.courses.show', $course->slug, false))->assertOk()->assertInertia(
            fn (Assert $page) => $page->where('course.coverUrl', Storage::disk('public')->url($course->cover_path))
        );
        $this->assertSame([], $this->provider->calls);
    }

    public function test_public_disk_write_failure_rolls_back_the_catalogue_and_keeps_the_reviewed_draft(): void
    {
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin, 1);
        $this->ready($draft);
        $this->post($this->link($draft, 'approve'), $this->approval($draft))->assertSessionHasNoErrors();

        $public = \Mockery::mock(\Illuminate\Filesystem\FilesystemAdapter::class);
        $public->shouldReceive('put')->once()->andReturn(false);
        $public->shouldReceive('delete')->once()->andReturn(true);
        Storage::set('public', $public);
        $this->post($this->link($draft, 'publish'))->assertSessionHasErrors('publish');
        $draft->refresh();
        $this->assertSame('approved', $draft->stage);
        $this->assertNull($draft->learning_course_id);
        $this->assertSame(0, $draft->releases()->count());
        Storage::disk('local')->assertExists($draft->cover_image_path);
    }

    public function test_published_old_ai_course_can_backfill_without_touching_the_current_release_or_lessons(): void
    {
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin, 1);
        $this->post($this->link($draft, 'approve'), ['confirm_facts' => true, 'confirm_learner' => true])->assertSessionHasNoErrors();
        $this->post($this->link($draft, 'publish'))->assertSessionHasNoErrors();
        $draft->refresh();
        $course = $draft->learningCourse()->firstOrFail();
        $lessons = $course->lessons;
        $previousRelease = $draft->published_release_id;
        $this->assertNull($course->cover_path);

        AiCourseSettings::current()->forceFill(['cover_enabled' => true])->save();
        Queue::fake();
        $this->post($this->link($draft, 'cover.generate'))->assertSessionHasErrors('cover');
        $this->post($this->link($draft, 'reopen'))->assertSessionHasNoErrors();
        Queue::assertNotPushed(GenerateCourseCover::class);
        $this->post($this->link($draft, 'cover.generate'))->assertSessionHasNoErrors();
        $this->assertSame('queued', $draft->refresh()->cover_status);
        $this->assertTrue($draft->cover_required);
        $this->assertSame($previousRelease, $draft->published_release_id);
        $this->assertTrue($course->refresh()->is_published);
        $this->assertNull($course->cover_path);
        $this->assertSame($lessons, $course->lessons);
        $this->assertNotNull($draft->lessons()->sole()->reviewed_at);
    }

    public function test_republish_of_existing_draft_without_generated_cover_preserves_manual_course_cover(): void
    {
        $admin = $this->admin();
        $draft = $this->reviewedDraft($admin, 1);
        $this->post($this->link($draft, 'approve'), ['confirm_facts' => true, 'confirm_learner' => true])->assertSessionHasNoErrors();
        $this->post($this->link($draft, 'publish'))->assertSessionHasNoErrors();
        $course = $draft->refresh()->learningCourse()->firstOrFail();
        $path = 'learning/course-covers/manual.webp';
        Storage::disk('public')->put($path, base64_decode(self::IMAGE));
        $course->update(['cover_path' => $path]);
        $this->post($this->link($draft, 'reopen'))->assertSessionHasNoErrors();
        $this->post($this->link($draft, 'submit'))->assertSessionHasNoErrors();
        $this->post($this->link($draft, 'approve'), ['confirm_facts' => true, 'confirm_learner' => true])->assertSessionHasNoErrors();
        $this->post($this->link($draft, 'publish'))->assertSessionHasNoErrors();
        $this->assertSame($path, $course->refresh()->cover_path);
        Storage::disk('public')->assertExists($path);
    }
}
