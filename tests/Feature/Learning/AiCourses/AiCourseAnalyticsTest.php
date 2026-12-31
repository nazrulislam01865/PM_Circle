<?php

namespace Tests\Feature\Learning\AiCourses;

use App\Models\LearningCourse;
use App\Services\Learning\CourseLessonProgress;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class AiCourseAnalyticsTest extends TestCase
{
    use AiCourseTestSupport;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpAiCourses();
        // 20:00 UTC is already the next calendar day in Asia/Dhaka, so learner dates must roll forward.
        $this->travelTo(CarbonImmutable::parse('2026-12-24 20:00', 'UTC'));
    }

    private function course(): LearningCourse
    {
        return LearningCourse::query()->create([
            'slug' => 'analytics-sample-course', 'title' => 'Analytics Sample Course', 'summary' => 'S', 'overview' => 'O', 'category' => 'Risk & Change',
            'level' => 'Beginner', 'minutes' => 20, 'access_tier' => 'free', 'is_published' => true, 'objectives' => ['One'],
            'outline' => [['title' => 'Core', 'topics' => ['First lesson', 'Second lesson']]],
            'lessons' => [['title' => 'First lesson', 'body' => 'Body one', 'section_title' => 'Core', 'topic_title' => 'First lesson'], ['title' => 'Second lesson', 'body' => 'Body two', 'section_title' => 'Core', 'topic_title' => 'Second lesson']],
        ]);
    }

    public function test_funnel_lessons_learners_and_feedback_use_platform_records(): void
    {
        $course = $this->course();
        [$k1, $k2] = array_column(app(CourseLessonProgress::class)->lessons($course), 'key');
        [$u1, $u2, $u3, $u4] = [$this->member(), $this->member(), $this->member(), $this->member()];
        $at = fn (int $days) => now()->subDays($days);
        DB::table('learning_course_views')->insert([
            ['user_id' => $u1->id, 'course_id' => $course->id, 'first_viewed_at' => $at(5)],
            ['user_id' => $u2->id, 'course_id' => $course->id, 'first_viewed_at' => $at(3)],
            ['user_id' => $u3->id, 'course_id' => $course->id, 'first_viewed_at' => $at(2)],
        ]);
        DB::table('learning_demo_course_enrollments')->insert([
            ['user_id' => $u1->id, 'course_slug' => $course->slug, 'created_at' => $at(5), 'updated_at' => $at(5)],
            ['user_id' => $u2->id, 'course_slug' => $course->slug, 'created_at' => $at(3), 'updated_at' => $at(3)],
            ['user_id' => $u4->id, 'course_slug' => $course->slug, 'created_at' => $at(40), 'updated_at' => $at(40)],
        ]);
        DB::table('learning_course_lesson_progress')->insert([
            ['user_id' => $u1->id, 'course_id' => $course->id, 'lesson_key' => $k1, 'created_at' => $at(4), 'updated_at' => $at(4), 'completed_at' => $at(4)],
            ['user_id' => $u1->id, 'course_id' => $course->id, 'lesson_key' => $k2, 'created_at' => $at(4), 'updated_at' => $at(4), 'completed_at' => null],
            ['user_id' => $u2->id, 'course_id' => $course->id, 'lesson_key' => $k1, 'created_at' => $at(3), 'updated_at' => $at(3), 'completed_at' => $at(3)],
            ['user_id' => $u2->id, 'course_id' => $course->id, 'lesson_key' => $k2, 'created_at' => $at(2), 'updated_at' => $at(2), 'completed_at' => $at(1)],
        ]);
        DB::table('learning_course_completions')->insert(['user_id' => $u2->id, 'course_id' => $course->id, 'course_title' => $course->title, 'completed_at' => $at(1)]);
        DB::table('learning_course_reviews')->insert(['course_id' => $course->id, 'user_id' => $u2->id, 'rating' => 5, 'body' => '', 'is_published' => true, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('learning_course_recommendations')->insert(['course_id' => $course->id, 'user_id' => $u1->id, 'created_at' => now()]);

        $admin = $this->admin();
        $query = '/pmwayadmin/learning/ai-courses/analytics?course=course:'.$course->id;
        $this->actingAs($admin)->get($query.'&tab=learners')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('admin/ai-courses/Analytics')
            ->where('filters', ['course' => 'course:'.$course->id, 'period' => '30', 'source' => 'platform', 'scope' => 'version', 'tab' => 'learners'])
            ->where('sources', [['value' => 'platform', 'label' => 'Platform records']])
            ->where('courses', fn ($courses) => collect($courses)->contains('value', 'course:'.$course->id))
            ->where('funnel', ['viewed' => 3, 'enrolled' => 2, 'started' => 2, 'progressing' => 1, 'completed' => 1, 'viewToEnrolPct' => 67])
            ->where('lessons', [['title' => 'First lesson', 'started' => 2, 'complete' => 2], ['title' => 'Second lesson', 'started' => 2, 'complete' => 1]])
            ->where('learners', [
                ['code' => 'Learner 01', 'status' => 'Progressing', 'enrolledAt' => '20 Dec', 'lessonsComplete' => 1, 'lessonsTotal' => 2, 'lastMilestone' => '21 Dec'],
                ['code' => 'Learner 02', 'status' => 'Completed', 'enrolledAt' => '22 Dec', 'lessonsComplete' => 2, 'lessonsTotal' => 2, 'lastMilestone' => '24 Dec'],
            ])
            ->where('feedback', ['ratingAverage' => 5, 'ratingCount' => 1, 'likes' => 1, 'helpfulYes' => 0, 'helpfulResponses' => 0, 'notHelpful' => 0, 'openIssues' => 0, 'reports' => []]));

        $this->get($query.'&period=all&scope=family')->assertInertia(fn (Assert $page) => $page
            ->where('funnel.enrolled', 3)->where('funnel.viewed', 3)->where('lessons', null)->where('learners', null));
        $this->get('/pmwayadmin/learning/ai-courses/all')->assertInertia(fn (Assert $page) => $page
            ->where('builtIn', fn ($rows) => collect($rows)->firstWhere('id', $course->id)['rollup'] == ['viewed' => 3, 'enrolled' => 3, 'progressing' => 1, 'completed' => 1, 'ratingAverage' => 5, 'ratingCount' => 1]));
    }

    public function test_first_course_views_are_recorded_for_members_only(): void
    {
        $course = $this->course();
        $member = $this->member();
        $this->actingAs($member)->get('/learning/courses/'.$course->slug)->assertOk();
        $this->travel(1)->days();
        $this->get('/learning/courses/'.$course->slug)->assertOk();
        $this->assertSame(1, DB::table('learning_course_views')->where('course_id', $course->id)->count());
        $this->assertSame(now()->subDay()->toDateTimeString(), Carbon::parse(DB::table('learning_course_views')->value('first_viewed_at'))->toDateTimeString());

        $other = $this->member();
        $this->actingAs($other)->get('/learning/courses/'.$course->slug, ['X-Inertia' => 'true', 'X-Inertia-Partial-Data' => 'course', 'X-Inertia-Partial-Component' => 'learning/CourseShow']);
        $this->get('/learning/courses/'.$course->slug, ['Purpose' => 'prefetch']);
        $this->actingAs($this->admin())->get('/learning/courses/'.$course->slug);
        $this->assertSame(1, DB::table('learning_course_views')->count());
    }

    public function test_all_courses_lists_every_course_library_course_with_role_aware_actions(): void
    {
        $published = $this->course();
        $draft = LearningCourse::query()->create([
            'slug' => 'library-draft-course', 'title' => 'Library Draft Course', 'summary' => 'S', 'overview' => 'O', 'category' => 'Risk & Change',
            'level' => 'Intermediate', 'minutes' => 35, 'access_tier' => 'plus', 'is_published' => false, 'objectives' => ['One'],
            'outline' => [['title' => 'Core', 'topics' => ['Only lesson']]], 'lessons' => [['title' => 'Only lesson', 'body' => 'Body', 'section_title' => 'Core', 'topic_title' => 'Only lesson']],
        ]);
        $row = fn (array $rows, int $id): array => collect($rows)->firstWhere('id', $id);

        $this->actingAs($this->admin())->get('/pmwayadmin/learning/ai-courses/all')->assertInertia(fn (Assert $page) => $page
            ->where('builtIn', fn ($rows) => $row($rows->all(), $published->id) === [
                'id' => $published->id, 'title' => 'Analytics Sample Course', 'isPublished' => true, 'accessTier' => 'free', 'level' => 'Beginner', 'minutes' => 20,
                'rollup' => $row($rows->all(), $published->id)['rollup'], 'enrolledCount' => 0, 'learnerHref' => '/learning/courses/analytics-sample-course',
                'analyticsHref' => '/pmwayadmin/learning/ai-courses/analytics?course=course%3A'.$published->id, 'historyHref' => '/pmwayadmin/learning/courses/'.$published->id.'/history', 'hasUnpublishedChanges' => false,
                'editHref' => '/pmwayadmin/learning/courses/'.$published->id.'/edit',
            ] && $row($rows->all(), $draft->id)['isPublished'] === false && $row($rows->all(), $draft->id)['learnerHref'] === null
                && $row($rows->all(), $draft->id)['analyticsHref'] === null && $row($rows->all(), $draft->id)['editHref'] === '/pmwayadmin/learning/courses/'.$draft->id.'/edit'));

        $this->get('/pmwayadmin/learning/ai-courses/all?stage=draft')->assertInertia(fn (Assert $page) => $page->where('builtIn', fn ($rows) => collect($rows)->contains('id', $draft->id) && collect($rows)->doesntContain('id', $published->id) && collect($rows)->every(fn ($item) => $item['isPublished'] === false)));
        $this->get('/pmwayadmin/learning/ai-courses/all?stage=published')->assertInertia(fn (Assert $page) => $page->where('builtIn', fn ($rows) => collect($rows)->contains('id', $published->id) && collect($rows)->doesntContain('id', $draft->id) && collect($rows)->every(fn ($item) => $item['isPublished'] === true)));
        $this->get('/pmwayadmin/learning/ai-courses/all?stage=in_review')->assertInertia(fn (Assert $page) => $page->where('builtIn', []));

        // A viewer without edit rights sees the courses but no edit link.
        $this->actingAs($this->admin(['courses.view']))->get('/pmwayadmin/learning/ai-courses/all')->assertInertia(fn (Assert $page) => $page
            ->where('builtIn', fn ($rows) => collect($rows)->contains('id', $draft->id) && collect($rows)->contains('id', $published->id) && collect($rows)->every(fn ($item) => $item['editHref'] === null)));
    }
}
