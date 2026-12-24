<?php

namespace Tests\Feature\Navigation;

use App\Models\Post;
use App\Models\Scenario;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class GrowthPublicFrontendTest extends TestCase
{
    use RefreshDatabase;

    public function test_search_projects_only_real_public_published_content(): void
    {
        $this->withoutVite();
        config(['newsletter.enabled' => true]);
        $author = User::factory()->create();
        $person = User::factory()->create(['name' => 'Project Scope Lead', 'status' => 'active']);
        $person->profile()->create(['visibility' => 'public', 'role' => 'Visible coordinator']);
        $restricted = User::factory()->create(['name' => 'Scope hidden profile', 'status' => 'active']);
        $restricted->profile()->create(['visibility' => 'private', 'role' => 'Scope specialist']);
        $poison = User::factory()->create(['name' => 'Unlisted Lead', 'status' => 'active']);
        $poison->profile()->create(['visibility' => 'public', 'role' => 'Scope hidden role', 'field_visibility' => ['current_job_title' => 'private']]);
        $public = $this->challenge('public-scope', 'published');
        $this->challenge('private-scope', 'draft');
        $this->challenge('future-scope', 'published', now()->addDay());
        $article = $this->article('public-scope-news', 'published');
        $this->article('private-scope-news', 'draft');
        $this->article('future-scope-news', 'published', now()->addDay());
        $post = Post::query()->create(['author_id' => $author->id, 'title' => 'Scope in discussions', 'body' => 'Work item', 'status' => 'published', 'visibility' => 'public', 'topic' => 'Project Management', 'published_at' => now()]);
        Post::query()->create(['author_id' => $author->id, 'title' => 'Scope private discussion', 'body' => 'Hidden work item', 'status' => 'published', 'visibility' => 'private', 'topic' => 'Project Management', 'published_at' => now()]);
        $this->get(route('growth.search', ['q' => 'scope']))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('public/GrowthSearch')->has('groups.challenges', 1)->has('groups.articles', 1)->has('groups.posts', 1)->has('groups.people', 1)
            ->where('groups.people.0.title', 'Project Scope Lead')
            ->where('groups.challenges.0.href', '/scenarios/'.$public->slug)
            ->where('groups.articles.0.href', '/newsroom/'.$article)
            ->where('groups.posts.0.href', '/posts/'.$post->id));
        $this->get(route('growth.search', ['q' => 'SCOPE', 'type' => 'articles']))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('groups.articles', 1)->missing('groups.challenges')->missing('groups.posts'));
        config(['newsletter.enabled' => false]);
        $this->get(route('growth.search', ['q' => 'scope']))->assertOk()->assertInertia(fn (Assert $page) => $page->missing('groups.articles'));
    }

    public function test_career_search_adds_guarded_destinations_without_private_data(): void
    {
        $this->withoutVite();
        $this->get(route('growth.search', ['q' => 'resume', 'type' => 'career']))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('public/GrowthSearch')->where('selectedType', 'career')
            ->has('groups.career', 1)->where('groups.career.0.href', '/ai-resume-assistant')
            ->missing('groups.people')->missing('groups.platform'));
        $this->get(route('growth.search', ['q' => 'AI at PMwaypoint']))->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('groups.platform', 1)->where('groups.platform.0.href', '/explore-ai'));
        $this->get('/membership?view=usage')->assertRedirect(route('login'));
    }

    public function test_the_original_member_home_redirect_is_preserved(): void
    {
        $this->withoutVite();
        $member = User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
        $this->actingAs($member)->get('/')->assertRedirect(route('dashboard'));
        $this->get('/?view=growth-home')->assertRedirect(route('dashboard'));
        $this->get('/dashboard?growth=overview')->assertOk()->assertInertia(fn (Assert $page) => $page->component('account/Growth'));
    }

    public function test_growth_help_request_is_persisted_and_restricted_to_the_member(): void
    {
        $this->withoutVite();
        $author = User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
        $other = User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
        $data = ['topic' => 'Account & profile', 'subject' => 'Help Center request', 'details' => 'Please help me update my profile.', 'submission_key' => (string) Str::uuid()];
        $this->post('/help-center/requests', $data)->assertRedirect(route('login'));
        $this->actingAs($author)->get('/help-center/guides')->assertOk()->assertInertia(fn (Assert $page) => $page->component('support/HelpCentre'));
        $this->post('/help-center/requests', $data)->assertRedirect();
        $id = DB::table('support_requests')->where('user_id', $author->id)->where('submission_key', $data['submission_key'])->value('id');
        $this->assertNotNull($id);
        $this->post('/help-center/requests', $data)->assertRedirect('/help-center/requests/'.$id);
        $this->assertDatabaseCount('support_requests', 1);
        $this->actingAs($other)->get('/help-center/requests/'.$id)->assertNotFound();
    }

    public function test_membership_landing_reads_the_real_plan_and_links_to_unchanged_usage(): void
    {
        $this->withoutVite();
        $this->get('/pricing?view=membership')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('billing/GrowthMembership')->where('guest', true));
        $this->get('/pricing')->assertOk()->assertInertia(fn (Assert $page) => $page->component('public/Pricing'));
        $member = User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
        $this->actingAs($member)->get('/membership')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('billing/GrowthMembership')->where('plan.code', 'free'));
        $this->get('/membership?view=membership')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('billing/GrowthMembership')->where('plan.code', 'free'));
        $this->get('/membership?view=usage')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('billing/PlanUsage')->where('plan.code', 'free'));
    }

    private function challenge(string $slug, string $status, ?\DateTimeInterface $publishedAt = null): Scenario
    {
        return Scenario::query()->create([
            'slug' => $slug, 'title' => "How to manage scope: $slug", 'summary' => 'Scope management', 'situation' => 'Document the decision.',
            'topics' => ['Project Management'], 'known_facts' => [], 'focus' => 'Scope', 'difficulty' => 'Intermediate', 'minutes' => 5,
            'status' => $status, 'published_at' => $publishedAt ?? now(), 'daily_slot' => null,
        ]);
    }

    private function article(string $slug, string $status, ?\DateTimeInterface $publishedAt = null): string
    {
        DB::table('newsletter_issues')->insert([
            'mode' => 'manual', 'kind' => 'analysis', 'status' => $status, 'category' => 'Project Management',
            'entity_slug' => 'scope', 'title' => 'A note on project scope', 'slug' => $slug, 'summary' => 'Scope management',
            'meta_description' => 'Scope management', 'takeaways' => '[]', 'body_markdown' => 'A real row for integration testing.',
            'sources' => '[]', 'confidence' => 90, 'hero_alt' => 'Project scope', 'hero_style' => 'editorial',
            'published_at' => $publishedAt ?? now(), 'created_at' => now(), 'updated_at' => now(),
        ]);

        return $slug;
    }
}
