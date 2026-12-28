<?php

namespace Tests\Feature\Learning;

use App\Models\LearningCourse;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class DiscussionExtrasTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    private function member(): User
    {
        return User::factory()->create(['is_admin' => false, 'status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]);
    }

    public function test_comment_image_is_stored_under_a_random_name_and_served(): void
    {
        Storage::fake('local');
        $name = $this->actingAs($this->member())->postJson('/comment-images', ['image' => UploadedFile::fake()->image('photo.jpg', 40, 30)])
            ->assertCreated()->json('name');
        $this->assertMatchesRegularExpression('/^[0-9a-f-]{36}\.webp$/', $name);
        Storage::disk('local')->assertExists('comment-images/'.$name);
        $this->get('/comment-images/'.$name)->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->postJson('/comment-images', ['image' => UploadedFile::fake()->create('note.txt', 2, 'text/plain')])->assertUnprocessable();
    }

    public function test_review_replies_and_reactions_reach_the_course_page(): void
    {
        $author = $this->member();
        $reader = $this->member();
        $course = LearningCourse::query()->create(['slug' => 'extras-course', 'title' => 'Extras course', 'summary' => 'Summary', 'category' => 'Project Management',
            'level' => 'Beginner', 'minutes' => 30, 'access_tier' => 'free', 'is_published' => true, 'sort_order' => 1, 'overview' => 'Overview', 'objectives' => [], 'outline' => [], 'lessons' => [['title' => 'One', 'body' => 'Body']]]);
        foreach ([$author, $reader] as $user) {
            DB::table('learning_demo_course_enrollments')->insert(['user_id' => $user->id, 'course_slug' => $course->slug, 'created_at' => now(), 'updated_at' => now()]);
        }
        $url = '/learning/courses/'.$course->slug;
        $this->actingAs($author)->post($url.'/reviews', ['rating' => 5, 'body' => 'Very practical course'])->assertSessionHasNoErrors();
        $review = (int) DB::table('learning_course_reviews')->value('id');

        $this->actingAs($reader)->post($url.'/reviews/'.$review.'/replies', ['body' => 'I agree'])->assertSessionHasNoErrors();
        $this->postJson('/content-reactions/review/'.$review, ['type' => 'like'])->assertOk()->assertJson(['reaction' => 'like', 'count' => 1]);
        $this->postJson('/content-reactions/review/'.$review, ['type' => 'love'])->assertOk()->assertJson(['reaction' => 'love', 'count' => 1]);

        $this->get($url)->assertInertia(fn (Assert $page) => $page->where('reviews.0.reactions.total', 1)
            ->where('reviews.0.reactions.viewer', 'love')->where('reviews.0.replies.0.body', 'I agree')->where('reviews.0.replies.0.own', true));
        $this->deleteJson('/content-reactions/review/'.$review)->assertOk()->assertJson(['reaction' => null, 'count' => 0]);
        $this->actingAs($author)->delete($url.'/reviews/'.$review.'/replies/'.DB::table('course_review_replies')->value('id'))->assertNotFound();
    }
}
