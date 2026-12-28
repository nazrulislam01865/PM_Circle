<?php

namespace Tests\Feature\Learning;

use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseAccess;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class StaffCoursePreviewTest extends TestCase
{
    use RefreshDatabase;

    public function test_course_staff_preview_any_published_lesson_and_members_still_only_the_first(): void
    {
        $access = new CourseAccess;
        $course = (new LearningCourse)->forceFill(['is_published' => true, 'access_tier' => 'free']);
        $admin = User::factory()->create()->forceFill(['is_admin' => true, 'status' => 'active']);
        $member = User::factory()->create()->forceFill(['status' => 'active', 'onboarding_step' => 3]);

        $this->assertTrue($access->canPreview($admin, $course, 3));
        $this->assertTrue($access->canPreview($member, $course, 1));
        $this->assertFalse($access->canPreview($member, $course, 2));
        $this->assertFalse($access->canPreview(null, $course, 1));
        $this->assertNull($access->staffReturn($member, $course));
        $course->id = 7;
        $this->assertSame('/admin/learning/courses/7/edit', $access->staffReturn($admin, $course));
        $draft = \App\Models\AiCourseDraft::query()->create(['uuid' => (string) \Illuminate\Support\Str::uuid(), 'created_by' => $admin->id, 'title' => 'Risk', 'topic' => 'Risk', 'tier' => 'Free', 'level' => 'Beginner',
            'audience' => 'New managers', 'blurb' => 'About risk', 'brief' => [], 'stage' => 'published', 'step' => 5]);
        $draft->forceFill(['learning_course_id' => \App\Models\LearningCourse::query()->value('id')])->save();
        $course->id = (int) $draft->learning_course_id;
        $this->assertSame("/admin/learning/ai-courses/{$draft->id}", $access->staffReturn($admin, $course));
        $course->is_published = false;
        $this->assertFalse($access->canPreview($admin, $course, 1));
    }
}
