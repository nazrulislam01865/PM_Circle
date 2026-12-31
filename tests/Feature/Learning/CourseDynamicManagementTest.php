<?php

namespace Tests\Feature\Learning;

use App\Models\LearningCourse;
use App\Models\User;
use App\Services\Learning\CourseLessonProgress;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class CourseDynamicManagementTest extends TestCase
{
    use \Tests\Concerns\PublishesCourseUpdates;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    private function member(bool $admin = false): User
    {
        return User::factory()->create(['is_admin' => $admin, 'status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
    }

    private function payload(): array
    {
        return [
            'title' => 'Dynamic learning test', 'summary' => 'Learn delivery.', 'overview' => 'Course overview.',
            'category' => 'Project Management', 'level' => 'Beginner', 'minutes' => 90, 'access_tier' => 'free',
            'is_published' => true, 'sort_order' => 2, 'objectives' => ['Learn planning'],
            'outline' => [['title' => 'Delivery', 'topics' => ['Planning', 'Quality']]],
            'lessons' => [
                ['title' => 'Plan a delivery', 'body' => 'Private planning material', 'section_title' => 'Delivery', 'topic_title' => 'Planning'],
                ['title' => 'Review quality', 'body' => 'Private quality material', 'section_title' => 'Delivery', 'topic_title' => 'Quality'],
            ],
            'presentation' => ['type' => 'Professional development', 'tags' => ['Planning'], 'provider_name' => 'Course provider test', 'provider_description' => 'Provider description',
                'faq' => [['question' => 'What will I learn?', 'answer' => 'Planning and quality.']], 'practice_examples' => [['question' => 'What is a milestone?', 'answer' => 'A significant event.']]],
        ];
    }

    private function createCourse(): LearningCourse
    {
        $this->actingAs($this->member(true))->post('/pmwayadmin/learning/courses', ['course_payload' => json_encode($this->payload(), JSON_THROW_ON_ERROR)])->assertSessionHasNoErrors()->assertRedirect();
        return LearningCourse::query()->where('slug', 'dynamic-learning-test')->firstOrFail();
    }

    private function enroll(User $member, LearningCourse $course): void
    {
        DB::table('learning_demo_course_enrollments')->insert(['user_id' => $member->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);
    }

    public function test_course_recommendations_are_member_scoped_and_idempotent(): void
    {
        $course = $this->createCourse();
        $first = $this->member();
        $second = $this->member();
        $url = '/learning/courses/'.$course->slug;
        $endpoint = $url.'/recommendation';
        $this->actingAs($this->member(true))->put($endpoint, ['recommended' => true])->assertForbidden();
        auth()->logout();
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('recommendCount', 0)->where('recommended', false));
        $this->put($endpoint, ['recommended' => true])->assertRedirect();
        $this->actingAs($first)->from($url)->put($endpoint, ['recommended' => true])->assertRedirect($url);
        $this->put($endpoint, ['recommended' => true])->assertRedirect();
        $this->assertDatabaseCount('learning_course_recommendations', 1);
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('recommendCount', 1)->where('recommended', true));
        $this->actingAs($second)->get($url)->assertInertia(fn (Assert $page) => $page->where('recommendCount', 1)->where('recommended', false));
        $this->put($endpoint, ['recommended' => true])->assertRedirect();
        $this->assertDatabaseCount('learning_course_recommendations', 2);
        $this->actingAs($first)->put($endpoint, ['recommended' => false])->assertRedirect();
        $this->put($endpoint, ['recommended' => false])->assertRedirect();
        $this->assertDatabaseCount('learning_course_recommendations', 1);
        $this->assertDatabaseHas('learning_course_recommendations', ['course_id' => $course->id, 'user_id' => $second->id]);
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('recommendCount', 1)->where('recommended', false));
        $this->put($endpoint, ['recommended' => 'invalid'])->assertSessionHasErrors('recommended');
        $course->update(['is_published' => false]);
        $this->put($endpoint, ['recommended' => true])->assertNotFound();
    }

    public function test_card_recommendation_counts_match_detail_and_member_lists(): void
    {
        $course = $this->createCourse();
        $first = $this->member();
        $second = $this->member();
        $url = '/learning/courses/'.$course->slug;
        $this->actingAs($first)->put($url.'/recommendation', ['recommended' => true])->assertRedirect();
        $this->actingAs($second)->put($url.'/recommendation', ['recommended' => true])->assertRedirect();
        $this->actingAs($first)->post($url.'/save')->assertRedirect();
        $this->enroll($first, $course);
        $catalog = app(\App\Domain\Learning\Queries\DemoCourseCatalog::class);
        $this->assertSame(2, collect($catalog->all(null))->firstWhere('slug', $course->slug)['recommendCount']);
        $this->assertSame(2, collect($catalog->all($first))->firstWhere('slug', $course->slug)['recommendCount']);
        $this->assertSame(2, collect($catalog->savedFor($first)->items())->firstWhere('slug', $course->slug)['recommendCount']);
        $this->assertSame(2, collect(app(CourseLessonProgress::class)->enrolledCourses($first, 'free'))->firstWhere('slug', $course->slug)['recommendCount']);
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('recommendCount', 2));
        $this->put($url.'/recommendation', ['recommended' => false])->assertRedirect();
        $this->assertSame(1, collect($catalog->all(null))->firstWhere('slug', $course->slug)['recommendCount']);
    }

    public function test_course_metadata_is_independently_saved_and_returned(): void
    {
        $admin = $this->member(true);
        $payload = $this->payload();
        $payload['presentation'] += [
            'audience' => 'New Scrum practitioners',
            'language' => 'English',
            'source_attribution' => 'Source and license',
            'course_note' => 'Independent course.',
        ];
        $this->actingAs($admin)->post('/pmwayadmin/learning/courses', ['course_payload' => json_encode($payload, JSON_THROW_ON_ERROR)])->assertSessionHasNoErrors();
        $course = LearningCourse::query()->where('slug', 'dynamic-learning-test')->firstOrFail();
        $this->assertSame($payload['overview'], $course->overview);
        foreach (['audience', 'language', 'source_attribution', 'course_note'] as $field) {
            $this->assertSame($payload['presentation'][$field], $course->presentation[$field]);
        }
        $this->get('/pmwayadmin/learning/courses/'.$course->id.'/edit')->assertInertia(fn (Assert $page) => $page->where('course.presentation.course_note', 'Independent course.'));
        $this->get('/learning/courses/'.$course->slug)->assertInertia(fn (Assert $page) => $page->where('course.overview', 'Course overview.')->where('course.presentation.audience', 'New Scrum practitioners')->where('course.presentation.language', 'English')->where('course.presentation.source_attribution', 'Source and license')->where('course.presentation.course_note', 'Independent course.'));
        $payload['presentation']['course_note'] = str_repeat('x', 10000);
        $this->put('/pmwayadmin/learning/courses/'.$course->id, $payload)->assertSessionHasNoErrors()->assertRedirect();
        $this->publishCourseUpdate($course)->assertSessionHasNoErrors();
        $this->assertSame($payload['presentation']['course_note'], $course->fresh()->presentation['course_note']);
        $payload['presentation']['course_note'] = str_repeat('x', 10001);
        $this->put('/pmwayadmin/learning/courses/'.$course->id, $payload)->assertSessionHasErrors('presentation.course_note');
        $this->assertSame(str_repeat('x', 10000), $course->fresh()->presentation['course_note']);
    }

    public function test_course_save_returns_to_the_selected_editor_and_new_lesson(): void
    {
        $admin = $this->member(true);
        $payload = $this->payload();
        $response = $this->actingAs($admin)->post('/pmwayadmin/learning/courses?editor_section=course-lessons&tab=questions&lesson_position=0', ['course_payload' => json_encode($payload, JSON_THROW_ON_ERROR)]);
        $course = LearningCourse::query()->where('slug', 'dynamic-learning-test')->firstOrFail();
        $uid = $course->lessons[0]['uid'];
        $destination = route('admin.learning-courses.edit', ['course' => $course, 'editor_section' => 'course-lessons', 'tab' => 'questions', 'lesson' => $uid]);
        $response->assertSessionHasNoErrors()->assertRedirect($destination);
        $payload['lessons'] = $course->lessons;
        $payload['title'] = 'Updated course title';
        $base = '/pmwayadmin/learning/courses/'.$course->id;
        $this->put($base.'?editor_section=course-lessons&tab=questions&lesson='.$uid, $payload)->assertSessionHasNoErrors()->assertRedirect($destination);
        $this->assertSame('Dynamic learning test', $course->fresh()->title);
        $this->get($destination)->assertInertia(fn (Assert $page) => $page->where('course.title', 'Updated course title')->where('update.changes', 1));
        $this->get($destination)->assertInertia(fn (Assert $page) => $page->where('editorSection', 'course-lessons')->where('lessonContent.initialLesson', $uid));
        $this->put($base.'?editor_section=course-info', $payload)->assertRedirect(route('admin.learning-courses.edit', ['course' => $course, 'editor_section' => 'course-info']));
    }

    public function test_admin_can_enable_and_disable_course_certificate(): void
    {
        $admin = $this->member(true);
        $payload = [...$this->payload(), 'certificate_enabled' => true];
        $this->actingAs($admin)->post('/pmwayadmin/learning/courses', ['course_payload' => json_encode($payload, JSON_THROW_ON_ERROR)])
            ->assertSessionHasNoErrors()->assertRedirect();
        $course = LearningCourse::query()->where('slug', 'dynamic-learning-test')->firstOrFail();
        $this->assertTrue($course->certificate_enabled);
        $base = '/pmwayadmin/learning/courses/'.$course->id;
        $this->get($base.'/edit')->assertInertia(fn (Assert $page) => $page->where('course.certificateEnabled', true));
        $payload['lessons'] = $course->lessons;
        $payload['certificate_enabled'] = false;
        $this->put($base, $payload)->assertSessionHasNoErrors()->assertRedirect();
        $this->assertFalse($course->fresh()->certificate_enabled);
        $this->put($base, [...$payload, 'certificate_enabled' => 'invalid'])->assertSessionHasErrors('certificate_enabled');
    }

    public function test_catalog_uses_real_enrollments_and_all_ratings(): void
    {
        $course = $this->createCourse();
        $first = $this->member();
        $second = $this->member();
        $catalog = app(\App\Domain\Learning\Queries\DemoCourseCatalog::class);
        $tile = fn () => collect($catalog->all(null))->firstWhere('slug', $course->slug);
        $this->assertSame(0, $tile()['learnerCount']);
        $this->assertNull($tile()['rating']);
        $this->enroll($first, $course);
        $this->enroll($second, $course);
        $course->reviews()->create(['user_id' => $first->id, 'rating' => 5, 'body' => 'Published review', 'is_published' => true]);
        $course->reviews()->create(['user_id' => $second->id, 'rating' => 1, 'body' => 'Pending review', 'is_published' => false]);
        $result = $tile();
        $this->assertSame(2, $result['learnerCount']);
        $this->assertSame(3.0, $result['rating']);
        $this->assertSame(2, $result['reviewCount']);
        foreach ([2, 3] as $rating) {
            $member = $this->member();
            $this->enroll($member, $course);
            $course->reviews()->create(['user_id' => $member->id, 'rating' => $rating, 'body' => '', 'is_published' => false]);
        }
        $this->assertSame(2.75, $tile()['rating']);
        $this->assertSame(4, $tile()['reviewCount']);
        $details = $catalog->findPublished($course->slug, true);
        $this->assertSame(2.75, $catalog->detailData($details)['rating']);
        $this->assertArrayNotHasKey('user_id', $result);
    }

    public function test_browse_courses_exposes_only_public_topic_tags_for_link_search(): void
    {
        $course = $this->createCourse();
        $catalog = app(\App\Domain\Learning\Queries\DemoCourseCatalog::class);
        DB::enableQueryLog();
        try {
            DB::flushQueryLog();
            $compact = collect($catalog->all(null))->firstWhere('slug', $course->slug);
            $compactQueries = count(DB::getQueryLog());
            DB::flushQueryLog();
            $card = collect($catalog->all(null, includeTopicTags: true))->firstWhere('slug', $course->slug);
            $this->assertSame($compactQueries, count(DB::getQueryLog()));
        } finally {
            DB::disableQueryLog();
        }
        $this->assertSame(2, $card['lessonCount']);
        $this->assertArrayNotHasKey('lessonCount', $compact);
        $this->assertSame(['Planning'], $card['topicTags']);
        $this->assertSame($course->objectives ?? [], $card['objectives']);
        $this->assertArrayNotHasKey('objectives', $compact);
        $course->update(['objectives' => ['Apply scheduling methods']]);
        $this->assertSame(['Apply scheduling methods'], collect($catalog->all(null, includeTopicTags: true))->firstWhere('slug', $course->slug)['objectives']);
        $this->assertArrayNotHasKey('presentation', $card);
        $this->assertArrayNotHasKey('lessons', $card);
        $this->assertArrayNotHasKey('topicTags', $compact);
        $course->update(['lessons' => array_slice($course->lessons, 0, 1)]);
        $this->assertSame(1, collect($catalog->all(null, includeTopicTags: true))->firstWhere('slug', $course->slug)['lessonCount']);
        $course->update(['lessons' => []]);
        $this->assertSame(0, collect($catalog->all(null, includeTopicTags: true))->firstWhere('slug', $course->slug)['lessonCount']);
        auth()->logout();

        $this->get('/learning?search=Planning')->assertInertia(fn (Assert $page) => $page
            ->component('learning/Catalog')->where('courses', fn ($courses) => collect($courses)->firstWhere('slug', $course->slug)['topicTags'] === ['Planning']));
    }

    public function test_browse_metadata_tracks_current_course_and_member_activity(): void
    {
        $course = $this->createCourse();
        $member = $this->member();
        $second = $this->member();
        $catalog = app(\App\Domain\Learning\Queries\DemoCourseCatalog::class);
        $card = fn (?User $viewer) => collect($catalog->all($viewer, includeTopicTags: true))->firstWhere('slug', $course->slug);

        $this->assertSame(90, $card(null)['minutes']);
        $this->assertSame(2, $card(null)['lessonCount']);
        $this->assertNull($card(null)['rating']);
        $this->assertSame(0, $card(null)['reviewCount']);
        $this->assertSame(0, $card(null)['recommendCount']);

        $course->update(['minutes' => 276, 'lessons' => array_slice($course->lessons, 0, 1)]);
        $course->reviews()->create(['user_id' => $member->id, 'rating' => 5, 'body' => '', 'is_published' => true]);
        $course->reviews()->create(['user_id' => $second->id, 'rating' => 4, 'body' => '', 'is_published' => false]);
        $course->recommendations()->attach($member->id, ['created_at' => now()]);

        foreach ([null, $member] as $viewer) {
            $data = $card($viewer);
            $this->assertSame(276, $data['minutes']);
            $this->assertSame(1, $data['lessonCount']);
            $this->assertSame(4.5, $data['rating']);
            $this->assertSame(2, $data['reviewCount']);
            $this->assertSame(1, $data['recommendCount']);
            $this->assertArrayNotHasKey('lessons', $data);
        }

        $course->recommendations()->detach($member->id);
        $this->assertSame(0, $card($member)['recommendCount']);
    }

    public function test_homepage_reuses_bounded_public_catalog_card_data_and_label(): void
    {
        $course = $this->createCourse();
        $course->update(['sort_order' => 0]);
        $learner = $this->member();
        $this->enroll($learner, $course);
        $course->reviews()->create(['user_id' => $learner->id, 'rating' => 5, 'body' => 'Published review', 'is_published' => true]);
        $hidden = $this->member();
        $course->reviews()->create(['user_id' => $hidden->id, 'rating' => 1, 'body' => 'Pending review', 'is_published' => false]);
        $content = \App\Models\HomePageContent::query()->firstOrCreate(['key' => 'home'], ['content' => []]);
        $presentation = \App\Support\Home\HomepagePresentation::resolve($content->content ?? []);
        $presentation['courses']['enabled'] = true;
        $presentation['courses']['limit'] = 1;
        $content->update(['content' => [...($content->content ?? []), 'homepage_v2' => $presentation]]);
        $settings = app(\App\Services\Learning\CatalogSettings::class);
        $settings->save([...$settings->get(), 'detail_button' => 'Explore course']);
        auth()->logout();

        $this->get('/')->assertInertia(fn (Assert $page) => $page->component('public/Home')
            ->has('courses', 1)->where('courseCardButton', 'Explore course')
            ->where('courses.0.slug', $course->slug)->where('courses.0.learnerCount', 1)
            ->where('courses.0.reviewCount', 2)->where('courses.0.rating', 3)->where('courses.0.lessonCount', 2)
            ->where('courses.0.saved', false)->where('courses.0.enrolled', false)
            ->missing('courses.0.lessons')->missing('courses.0.user_id'));
    }

    public function test_admin_creates_course_and_public_metadata_without_leaking_private_lessons(): void
    {
        $course = $this->createCourse();
        $this->assertFalse($course->certificate_enabled);
        $this->assertTrue(Str::isUuid($course->lessons[0]['uid']));
        $this->assertNotSame($course->lessons[0]['uid'], $course->lessons[1]['uid']);
        auth()->logout();
        $this->get('/learning/courses/'.$course->slug)->assertInertia(fn (Assert $page) => $page
            ->component('learning/CourseShow')->where('course.presentation.provider_name', 'Course provider test')
            ->where('course.presentation.faq.0.question', 'What will I learn?')->where('course.lessons.0.topicTitle', 'Planning')
            ->where('course.lessons.0.body', null)->where('course.reviewCount', 0));
    }

    public function test_lesson_documents_are_scoped_and_private_and_cannot_be_orphaned(): void
    {
        $course = $this->createCourse();
        $uid = $course->lessons[0]['uid'];
        $base = '/pmwayadmin/learning/courses/'.$course->id;
        $data = ['title' => 'Planning document', 'section_title' => 'Delivery', 'lesson_uid' => $uid, 'kind' => 'link', 'url' => 'https://example.org/planning', 'is_published' => true];
        $this->post($base.'/resources', [...$data, 'lesson_uid' => (string) Str::uuid()])->assertSessionHasErrors('lesson_uid');
        $this->post($base.'/resources', [...$data, 'lesson_uid' => null])->assertSessionHasErrors('lesson_uid');
        $this->post($base.'/resources', $data)->assertSessionHasNoErrors()->assertRedirect();
        $resource = $course->resources()->firstOrFail();
        $this->get($base.'/content?tab=resources&lesson='.$uid)->assertRedirect(route('admin.learning-courses.edit', ['course' => $course, 'tab' => 'resources', 'lesson' => $uid]));
        $this->get($base.'/edit')->assertInertia(fn (Assert $page) => $page->component('admin/LearningCourseEditor')->where('lessonContent', null));
        $this->get($base.'/edit?editor_section=course-resources')->assertInertia(fn (Assert $page) => $page->where('editorSection', 'course-resources')->where('lessonContent.initialTab', 'resources')->where('lessonContent.resources.total', 1));
        $this->get($base.'/edit?tab=resources&lesson='.$uid)->assertInertia(fn (Assert $page) => $page
            ->component('admin/LearningCourseEditor')->where('lessonContent.resources.total', 1)->where('lessonContent.questions.total', 0));
        $this->get($base.'/edit?tab=resources&lesson='.$course->lessons[1]['uid'])->assertInertia(fn (Assert $page) => $page->where('lessonContent.resources.total', 0));
        $this->get($base.'/edit?tab=resources&lesson='.Str::uuid())->assertNotFound();
        $payload = $this->payload();
        $payload['lessons'] = [$course->lessons[1]];
        // A live lesson with files can be left out of an update; its files stay with the learners' record of it.
        $this->put($base, $payload)->assertSessionHasNoErrors();
        $this->assertCount(2, $course->fresh()->lessons);
        $this->delete($base.'/update')->assertSessionHasNoErrors();
        $member = $this->member();
        $url = '/learning/courses/'.$course->slug;
        $this->actingAs($member)->get($url.'/resources/'.$resource->id)->assertForbidden();
        $this->enroll($member, $course);
        $this->get($url.'/lessons/1')->assertInertia(fn (Assert $page) => $page->has('resources', 1)->where('resources.0.title', 'Planning document'));
        $this->get($url.'/lessons/2')->assertInertia(fn (Assert $page) => $page->has('resources', 0));
        $this->get($url.'/resources/'.$resource->id)->assertRedirect('https://example.org/planning');
        $course->update(['is_published' => false]);
        $this->get($url.'/resources/'.$resource->id)->assertForbidden();
    }

    public function test_published_resources_from_all_lessons_appear_together_without_leaking_draft_or_cross_lesson_files(): void
    {
        $course = $this->createCourse();
        $base = '/pmwayadmin/learning/courses/'.$course->id;
        foreach ([['Planning link', 0, true], ['Quality link', 1, true], ['Draft link', 1, false]] as [$title, $index, $published]) {
            $this->post($base.'/resources', [
                'title' => $title, 'section_title' => 'Delivery', 'lesson_uid' => $course->lessons[$index]['uid'],
                'kind' => 'link', 'url' => 'https://example.org/resource', 'is_published' => $published,
            ])->assertSessionHasNoErrors()->assertRedirect();
        }
        $learner = $this->member();
        $url = '/learning/courses/'.$course->slug;
        $this->actingAs($learner)->get($url)->assertInertia(fn (Assert $page) => $page->has('resources', 0));
        $this->enroll($learner, $course);
        $this->actingAs($learner)->get($url)->assertInertia(fn (Assert $page) => $page
            ->has('resources', 2)->where('resources.0.title', 'Planning link')->where('resources.0.lessonTitle', 'Plan a delivery')
            ->where('resources.1.title', 'Quality link')->where('resources.1.lessonTitle', 'Review quality'));
        $this->get($url.'/lessons/1')->assertInertia(fn (Assert $page) => $page->has('resources', 1)->where('resources.0.title', 'Planning link'));
        $this->get($url.'/lessons/2')->assertInertia(fn (Assert $page) => $page->has('resources', 1)->where('resources.0.title', 'Quality link'));
        $this->get($base.'/edit?tab=resources')->assertForbidden();
    }

    public function test_uploaded_lecture_documents_use_private_storage_and_entitlement_gate(): void
    {
        Storage::fake('local');
        $course = $this->createCourse();
        $base = '/pmwayadmin/learning/courses/'.$course->id;
        $file = UploadedFile::fake()->create('planning.pdf', 8, 'application/pdf');
        $this->post($base.'/resources', [
            'title' => 'Planning PDF', 'section_title' => 'Delivery', 'lesson_uid' => $course->lessons[0]['uid'],
            'kind' => 'file', 'file' => $file, 'is_published' => true,
        ])->assertSessionHasNoErrors()->assertRedirect();
        $resource = $course->resources()->firstOrFail();
        Storage::disk('local')->assertExists($resource->file_path);
        $learner = $this->member();
        $url = '/learning/courses/'.$course->slug.'/resources/'.$resource->id;
        $this->actingAs($learner)->get($url)->assertForbidden();
        $this->enroll($learner, $course);
        $this->get($url)->assertOk()->assertDownload('planning.pdf');
        $course->update(['access_tier' => 'paid']);
        $this->get($url)->assertForbidden();
    }

    public function test_adding_metadata_and_reordering_does_not_reset_existing_progress_keys(): void
    {
        $course = $this->createCourse();
        $service = app(CourseLessonProgress::class);
        $before = array_column($service->lessons($course), 'key');
        $lessons = $course->lessons;
        unset($lessons[0]['uid'], $lessons[0]['section_title'], $lessons[0]['topic_title']);
        $course->lessons = $lessons;
        $this->assertSame($before, array_column($service->lessons($course), 'key'));
        $course->lessons = array_reverse($lessons);
        $this->assertSame(array_reverse($before), array_column($service->lessons($course), 'key'));
    }

    public function test_reviews_require_enrollment_publish_rating_and_bound_comments(): void
    {
        $course = $this->createCourse();
        $admin = auth()->user();
        $learner = $this->member();
        $url = '/learning/courses/'.$course->slug;
        $this->actingAs($learner)->post($url.'/reviews', ['rating' => 5, 'body' => 'Helpful course.'])->assertForbidden();
        $this->enroll($learner, $course);
        $this->post($url.'/reviews', ['rating' => 5, 'body' => 'Helpful course.'])->assertRedirect();
        $review = $course->reviews()->firstOrFail();
        $this->assertTrue($review->is_published);
        auth()->logout();
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('course.reviewCount', 1)->where('course.rating', 5)->where('ratingDistribution', [0, 0, 0, 0, 1])->where('reviews.0.body', 'Helpful course.')->missing('reviews.0.user_id')->missing('reviews.0.reviewer_name'));
        $moderate = '/pmwayadmin/learning/courses/'.$course->id.'/reviews/'.$review->id;
        $commentId = json_decode($review->comments, true)[0]['id'];
        $this->actingAs($learner)->post($url.'/reviews', ['operation' => 'edit', 'comment_id' => $commentId, 'body' => 'Updated review.'])->assertRedirect();
        $this->assertSame(1, $course->reviews()->count());
        $this->assertTrue($review->fresh()->is_published);
        auth()->logout();
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('reviews.0.body', 'Updated review.'));
        $this->actingAs($admin)->patch($moderate, ['is_published' => true, 'revision' => hash('sha256', '5:Helpful course.')])->assertSessionHasErrors('review');
        $this->actingAs($learner)->get($url)->assertInertia(fn (Assert $page) => $page->where('ownReview.id', $review->id)->where('ownReview.rating', 5)->has('ownReview.comments', 1));
        $other = $this->member();
        $this->actingAs($other)->delete($url.'/reviews')->assertForbidden();
        $this->enroll($other, $course);
        $this->delete($url.'/reviews')->assertRedirect();
        $this->assertSame(1, $course->reviews()->count());
        $this->actingAs($admin)->patch($moderate, ['is_published' => false, 'revision' => hash('sha256', '5:Updated review.')])->assertSessionHasNoErrors()->assertRedirect();
        auth()->logout();
        $this->get($url)->assertInertia(fn (Assert $page) => $page->has('reviews', 0)->where('course.reviewCount', 1));
        $this->actingAs($learner)->post($url.'/reviews', ['operation' => 'edit', 'comment_id' => $commentId, 'body' => 'Updated while hidden.'])->assertSessionHasNoErrors();
        $this->assertFalse($review->fresh()->is_published);
        $this->actingAs($admin)->patch($moderate, ['is_published' => true, 'revision' => hash('sha256', '5:Updated while hidden.')])->assertSessionHasNoErrors()->assertRedirect();
        $this->actingAs($learner);
        foreach (range(2, 5) as $number) {
            $this->post($url.'/reviews', ['operation' => 'add', 'body' => 'Comment '.$number])->assertSessionHasNoErrors();
        }
        $this->post($url.'/reviews', ['operation' => 'add', 'body' => 'Comment 6'])->assertSessionHasErrors('body');
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('ownReview.rating', 5)->has('ownReview.comments', 5));
        $this->post($url.'/reviews', ['operation' => 'remove', 'comment_id' => $commentId])->assertSessionHasNoErrors();
        $this->get($url)->assertInertia(fn (Assert $page) => $page->has('ownReview.comments', 4)->where('course.reviewCount', 1));
        $this->delete($url.'/reviews')->assertRedirect();
        $this->assertSame(0, $course->reviews()->count());
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('course.reviewCount', 0)->where('course.rating', null)->where('ownReview', null));
        $this->post($url.'/reviews', ['rating' => 5])->assertRedirect();
        $this->assertSame('', $course->reviews()->firstOrFail()->body);
        $this->actingAs($other)->post($url.'/reviews', ['rating' => 4, 'body' => 'Good course.'])->assertSessionHasNoErrors();
        auth()->logout();
        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('course.reviewCount', 2)->where('course.rating', 4.5)->where('ratingDistribution', [0, 0, 0, 1, 1])->has('reviews', 1)->where('reviews.0.body', 'Good course.'));
    }
}
