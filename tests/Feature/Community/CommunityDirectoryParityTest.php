<?php

namespace Tests\Feature\Community;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class CommunityDirectoryParityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config(['community.engagement_stats_reads' => false, 'community.engagement_stats_writes' => false,
            'community.engagement_write_gate' => false]);
    }

    public function test_restricted_tab_is_owner_only_and_never_loads_a_published_page(): void
    {
        $owner = User::factory()->create(['onboarding_step' => 3]);
        $other = User::factory()->create(['onboarding_step' => 3]);
        $restricted = Post::create(['author_id' => $owner->id, 'body' => 'Owner restriction',
            'status' => 'restricted', 'visibility' => 'public']);
        Post::create(['author_id' => $other->id, 'body' => 'Other restriction',
            'status' => 'restricted', 'visibility' => 'public']);
        $hidden = Post::create(['author_id' => $other->id, 'body' => 'Hidden post',
            'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        DB::table('post_hides')->insert(['post_id' => $hidden->id, 'user_id' => $owner->id, 'created_at' => now()]);
        $this->get('/community?tab=restricted')->assertForbidden();
        $this->actingAs($owner)->get('/community?tab=restricted')->assertOk()->assertInertia(fn ($page) => $page
            ->where('feedTab', 'restricted')->where('posts.data', [])->where('posts.has_more', false)
            ->where('postChecks.restricted_count', 1)->has('postChecks.posts', 1)->where('postChecks.posts.0.id', $restricted->id));
        $this->get('/community?tab=all')->assertOk()->assertInertia(fn ($page) => $page->where('posts.data', []));
        $this->get('/community?tab=hidden')->assertOk()->assertInertia(fn ($page) => $page->has('posts.data', 1)->where('posts.data.0.id', $hidden->id));
    }

    public function test_directory_filters_use_saved_visible_values_and_combine_with_sort(): void
    {
        $matching = User::factory()->create(['name' => 'Alpha Project', 'onboarding_step' => 3]);
        $matching->profile()->create(['visibility' => 'public', 'role' => 'Project Manager', 'industry' => 'Technology', 'city' => 'Dhaka', 'country' => 'Bangladesh']);
        $other = User::factory()->create(['name' => 'Beta Project', 'onboarding_step' => 3]);
        $other->profile()->create(['visibility' => 'public', 'role' => 'Project Manager', 'industry' => 'Technology', 'city' => 'Chattogram', 'country' => 'Bangladesh']);
        $blank = User::factory()->create(['onboarding_step' => 3]);
        $blank->profile()->create(['visibility' => 'public', 'role' => ' ', 'industry' => ' ', 'city' => '', 'country' => '']);
        $this->get('/members')->assertOk()->assertInertia(fn ($page) => $page
            ->where('filterOptions.roles', ['Project Manager'])->where('filterOptions.industries', ['Technology'])->has('filterOptions.locations', 2));
        $query = http_build_query(['role' => 'Project Manager', 'industry' => 'Technology', 'location' => 'Dhaka|Bangladesh', 'search' => 'Alpha', 'sort' => 'name']);
        $this->get('/members?'.$query)->assertOk()->assertInertia(fn ($page) => $page
            ->where('members.total', 1)->where('members.data.0.id', $matching->id)->where('filters.sort', 'name'));
        $this->get('/members?role=Project+Manager&sort=name')->assertOk()->assertInertia(fn ($page) => $page
            ->where('members.total', 2)->where('members.data.0.id', $matching->id)->where('members.data.1.id', $other->id));
    }
}
