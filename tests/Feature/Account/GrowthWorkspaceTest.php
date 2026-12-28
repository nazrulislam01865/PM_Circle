<?php

namespace Tests\Feature\Account;

use App\Domain\Growth\GrowthArticleReads;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class GrowthWorkspaceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config(['newsletter.enabled' => true]);
    }

    private function member(): User
    {
        return User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
    }

    private function issue(string $slug, string $status = 'published'): int
    {
        return DB::table('newsletter_issues')->insertGetId(['mode' => 'manual', 'kind' => 'evergreen', 'status' => $status, 'category' => 'Teamwork', 'entity_slug' => $slug, 'title' => $slug, 'slug' => $slug, 'summary' => 'Summary', 'meta_description' => 'description', 'takeaways' => '[]', 'body_markdown' => 'Article text', 'sources' => '[]', 'confidence' => 80, 'hero_alt' => '', 'hero_style' => 'editorial', 'published_at' => now()->subMinute()]);
    }

    public function test_own_real_data_and_hidden_content_across_workspace_tabs(): void
    {
        $me = $this->member();
        $other = $this->member();
        $s = DB::table('scenarios')->insertGetId(['slug' => 'decision', 'title' => 'A decision', 'summary' => 'Summary', 'situation' => 'Situation', 'known_facts' => '[]', 'topics' => '["Leadership"]', 'focus' => 'decision', 'status' => 'published', 'published_at' => now()->subHour()]);
        foreach ([[$me, 8], [$other, 1]] as [$u,$score]) {
            DB::table('scenario_responses')->insert(['user_id' => $u->id, 'scenario_id' => $s, 'body' => 'x', 'ai_score' => $score, 'created_at' => now()]);
        }
        DB::table('scenario_reactions')->insert(['user_id' => $me->id, 'scenario_id' => $s, 'type' => 'save', 'created_at' => now()]);
        $published = $this->issue('published-story');
        DB::table('newsletter_issues')->where('id', $published)->update(['cover_status' => 'ready', 'cover_path' => 'private/location.webp']);
        $draft = $this->issue('invisible-draft', 'draft');
        foreach ([$published, $draft] as $id) {
            DB::table('member_growth_article_reads')->insert(['user_id' => $me->id, 'issue_id' => $id, 'first_read_at' => now()]);
            DB::table('newsletter_bookmarks')->insert(['user_id' => $me->id, 'article_id' => $id, 'created_at' => now()]);
        }
        $this->actingAs($me)->get('/dashboard?growth=overview')->assertOk()->assertInertia(fn ($page) => $page->component('account/Growth')->where('workspace.completed', 1)->where('workspace.read', 1)->where('workspace.savedCount', 2)->where('workspace.average', 8));
        $this->get('/dashboard?growth=progress&period=month')->assertOk()->assertInertia(fn ($page) => $page->has('workspace.evaluations', 1)->where('workspace.evaluations.0.score', 8)->where('workspace.skills.0.name', 'Leadership'));
        $this->get('/dashboard?growth=saved&kind=news')->assertOk()->assertInertia(fn ($page) => $page->has('workspace.stream.items', 1)->where('workspace.stream.items.0.title', 'published-story')->where('workspace.stream.items.0.media', '/newsroom/published-story/cover'));
        config(['newsletter.enabled' => false]);
        $this->get('/dashboard?growth=saved&kind=news')->assertOk()->assertInertia(fn ($page) => $page->where('workspace.stream.items', []));
        $this->get('/dashboard?growth=activity')->assertOk()->assertInertia(fn ($page) => $page->where('workspace.locked', true)->missing('workspace.stream'));
    }

    public function test_saved_content_also_lists_saved_courses_and_insights(): void
    {
        $me = $this->member();
        $course = \Illuminate\Support\Facades\DB::table('learning_courses')->where('is_published', true)->whereNull('deleted_at')->value('slug');
        $insight = \Illuminate\Support\Facades\DB::table('trend_articles')->where('status', 'published')->where('published_at', '<=', now())->first(['id', 'slug']);
        $this->assertNotNull($course);
        $this->assertNotNull($insight);
        \Illuminate\Support\Facades\DB::table('learning_demo_course_saves')->insert(['user_id' => $me->id, 'course_slug' => $course, 'created_at' => now(), 'updated_at' => now()]);
        \Illuminate\Support\Facades\DB::table('trend_bookmarks')->insert(['user_id' => $me->id, 'article_id' => $insight->id, 'created_at' => now(), 'updated_at' => now()]);

        $this->actingAs($me)->get('/dashboard?growth=saved&kind=course')->assertOk()->assertInertia(fn ($p) => $p->has('workspace.stream.items', 1)->where('workspace.stream.items.0.href', '/dashboard/learning/courses/'.$course));
        $this->get('/dashboard?growth=saved&kind=insight')->assertOk()->assertInertia(fn ($p) => $p->has('workspace.stream.items', 1)->where('workspace.stream.items.0.href', '/insights/'.$insight->slug));
        $this->get('/dashboard?growth=saved')->assertOk()->assertInertia(fn ($p) => $p->has('workspace.stream.items', 2));
    }

    public function test_saved_content_removal_uses_the_original_stores_and_does_not_cross_accounts(): void
    {
        $me = $this->member();
        $other = $this->member();
        $story = $this->issue('saved-story');
        $post = DB::table('posts')->insertGetId([
            'author_id' => $other->id, 'title' => 'Saved conversation', 'body' => 'Public body',
            'visibility' => 'public', 'status' => 'published', 'published_at' => now()->subMinute(),
        ]);
        $this->actingAs($me)->postJson('/newsroom/saved-story/bookmark')->assertOk()->assertJson(['saved' => true]);
        $this->postJson('/posts/'.$post.'/save')->assertOk()->assertJson(['saved' => true]);
        $this->get('/dashboard?growth=saved')->assertOk()->assertInertia(fn ($p) => $p->has('workspace.stream.items', 2));
        $this->actingAs($other)->get('/dashboard?growth=saved')->assertOk()->assertInertia(fn ($p) => $p->where('workspace.stream.items', []));
        $this->deleteJson('/posts/'.$post.'/save')->assertOk();
        $this->assertDatabaseHas('post_saves', ['post_id' => $post, 'user_id' => $me->id]);
        $this->actingAs($me)->deleteJson('/newsroom/saved-story/bookmark')->assertOk()->assertJson(['saved' => false]);
        $this->deleteJson('/posts/'.$post.'/save')->assertOk()->assertJson(['saved' => false]);
        $this->assertDatabaseMissing('newsletter_bookmarks', ['article_id' => $story, 'user_id' => $me->id]);
        $this->assertDatabaseMissing('post_saves', ['post_id' => $post, 'user_id' => $me->id]);
        $this->get('/dashboard?growth=saved')->assertOk()->assertInertia(fn ($p) => $p->where('workspace.stream.items', []));
    }

    public function test_calendar_holds_whole_months_and_marks_today(): void
    {
        $today = now('Asia/Dhaka');
        $index = (int) now('Asia/Dhaka')->startOfMonth()->subMonths(5)->diffInDays(now('Asia/Dhaka')->startOfDay());
        $this->actingAs($this->member())->get('/dashboard?growth=overview')->assertOk()->assertInertia(fn ($p) => $p
            ->has('workspace.week', (int) now('Asia/Dhaka')->startOfMonth()->subMonths(5)->diffInDays(now('Asia/Dhaka')->startOfMonth()->addMonth()))
            ->where('workspace.week.0.number', 1)
            ->where('workspace.week.'.$index.'.today', true)
            ->where('workspace.week.'.$index.'.date', $today->toDateString()));
    }

    public function test_owner_habits_persist_idempotently_and_cannot_modify_others(): void
    {
        $me = $this->member();
        $other = $this->member();
        $day = now()->toDateString();
        $path = '/dashboard/growth/habits/challenge';
        $this->put($path, ['checked' => true, 'day' => $day])->assertRedirect();
        $this->actingAs($me);
        foreach ([0, 1] as $_) {
            $this->put($path, ['checked' => true, 'day' => $day, 'user_id' => $other->id])->assertRedirect('/dashboard?growth=overview');
        }
        $this->assertDatabaseCount('member_growth_habits', 1);
        $this->assertDatabaseHas('member_growth_habits', ['user_id' => $me->id, 'day' => $day, 'habit' => 'challenge']);
        $this->get('/dashboard?growth=overview')->assertOk()->assertInertia(fn ($p) => $p->where('workspace.habits', ['challenge']));
        $this->put($path, ['checked' => false, 'day' => now()->subDay()->toDateString()])->assertStatus(409);
        $this->put($path, ['checked' => false, 'day' => $day])->assertRedirect();
        $this->assertDatabaseCount('member_growth_habits', 0);
    }

    public function test_activity_filters_and_milestones_follow_current_member_catalog_and_publication(): void
    {
        $me = $this->member();
        $other = $this->member();
        DB::table('temporary_memberships')->insert(['user_id' => $me->id, 'plan_code' => 'plus', 'months' => 1, 'starts_at' => now()->subHour(), 'ends_at' => now()->addMonth(), 'created_at' => now(), 'updated_at' => now()]);
        $article = $this->issue('member-read');
        DB::table('member_growth_article_reads')->insert(['user_id' => $me->id, 'issue_id' => $article, 'first_read_at' => now()->subMinutes(2)]);
        foreach ([[$me, 'visible', 'public'], [$other, 'other-person', 'public'], [$me, 'restricted', 'private']] as [$user,$title,$scope]) {
            DB::table('posts')->insert(['author_id' => $user->id, 'title' => $title, 'body' => 'text', 'visibility' => $scope, 'status' => 'published', 'published_at' => now()->subMinute(), 'created_at' => now()->subMinute()]);
        }
        $this->actingAs($me)->get('/dashboard?growth=activity&kind=community')->assertOk()->assertInertia(fn ($p) => $p->has('workspace.stream.items', 1)->where('workspace.stream.items.0.title', 'visible'));
        $this->get('/dashboard?growth=milestones')->assertOk()->assertInertia(fn ($p) => $p->has('workspace.milestones', 6)->where('workspace.milestones.4.name', 'Curious reader')->where('workspace.milestones.4.earned', true)->where('workspace.milestones.0.earned', false));
        DB::table('growth_milestone_definitions')->where('code', 'curious-reader')->update(['enabled' => false]);
        $this->get('/dashboard?growth=milestones')->assertOk()->assertInertia(fn ($p) => $p->has('workspace.milestones', 5));
        DB::table('member_activity_visibility')->insert(['user_id' => $me->id, 'hidden_before' => now(), 'created_at' => now(), 'updated_at' => now()]);
        $this->get('/dashboard?growth=activity')->assertOk()->assertInertia(fn ($p) => $p->where('workspace.stream.items', []));
    }

    public function test_read_tracking_excludes_prefetch_and_guest_and_is_idempotent(): void
    {
        $id = $this->issue('story');
        $me = $this->member();
        $request = Request::create('/newsroom/story');
        GrowthArticleReads::record($request, $id);
        $request->setUserResolver(fn () => $me);
        $request->headers->set('Sec-Purpose', 'prefetch');
        GrowthArticleReads::record($request, $id);
        $this->assertDatabaseCount('member_growth_article_reads', 0);
        $request->headers->remove('Sec-Purpose');
        GrowthArticleReads::record($request, $id);
        GrowthArticleReads::record($request, $id);
        $this->assertDatabaseCount('member_growth_article_reads',1);
        $this->assertDatabaseHas('member_growth_article_reads',['user_id' => $me->id, 'issue_id' => $id]);
    }
}
