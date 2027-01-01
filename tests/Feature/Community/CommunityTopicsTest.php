<?php

namespace Tests\Feature\Community;

use App\Domain\Community\Queries\GrowthConversations;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class CommunityTopicsTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_migration_moves_posts_and_a_customised_list_to_the_new_names(): void
    {
        $this->assertCount(18, GrowthConversations::topics());
        $user = User::factory()->create(['onboarding_step' => 3]);
        $post = Post::query()->forceCreate(['author_id' => $user->id, 'body' => 'Hello', 'topic' => 'Question', 'status' => 'published',
            'visibility' => 'public', 'tags' => ['Agile', 'Delivery'], 'published_at' => now()]);
        DB::table('master_data_options')->insert(['category' => GrowthConversations::CATEGORY, 'value' => 'agile', 'label' => 'Agile', 'sort_order' => 1, 'is_active' => true]);
        $migration = require database_path('migrations/2027_01_01_000001_rename_community_topics.php');

        $migration->up();

        $this->assertSame(['Agile & Scrum', 'Delivery'], $post->refresh()->tags);
        $this->assertSame(GrowthConversations::TOPICS, GrowthConversations::topics());
    }
}
