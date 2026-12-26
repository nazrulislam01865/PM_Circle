<?php

namespace Tests\Feature\Community;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ModerationAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_reports_alert_admins_and_admins_can_restrict_and_suspend(): void
    {
        [$author, $reporter] = User::factory()->count(2)->create(['onboarding_step' => 3, 'status' => 'active']);
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $post = Post::create(['author_id' => $author->id, 'body' => 'Hello', 'topic' => 'General Post', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);

        $this->actingAs($reporter)->postJson("/posts/{$post->id}/report", ['reason' => 'spam'])->assertCreated();
        $this->assertSame(1, DB::table('notifications')->where('notifiable_id', $admin->id)->where('type', 'report_received')->count());

        $this->actingAs($admin)->patch("/pmwayadmin/member-access/{$author->id}", ['action' => 'restrict', 'days' => 7])->assertSessionHasNoErrors()->assertRedirect();
        $this->actingAs($author)->post('/posts', ['topic' => 'General Post', 'body' => 'Blocked'])->assertSessionHasErrors('body');

        $this->actingAs($admin)->patch("/pmwayadmin/member-access/{$author->id}", ['action' => 'suspend'])->assertRedirect();
        $this->actingAs($author->fresh())->post('/posts', ['topic' => 'General Post', 'body' => 'Blocked'])->assertForbidden();
        $this->actingAs($admin)->patch("/pmwayadmin/member-access/{$author->id}", ['action' => 'restore'])->assertRedirect();
        $this->assertSame('active', $author->fresh()->status);
        $this->assertSame(3, DB::table('activity_audit_events')->where('member_id', $author->id)->count());

        $this->actingAs($reporter)->patch("/pmwayadmin/member-access/{$author->id}", ['action' => 'suspend'])->assertForbidden();
    }

    public function test_post_and_comment_lengths_are_limited_and_the_eleventh_post_is_refused(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
        $this->actingAs($member)->post('/posts', ['topic' => 'General Post', 'body' => str_repeat('a', 3001)])->assertSessionHasErrors('body');
        $post = Post::create(['author_id' => $member->id, 'body' => 'Hello', 'topic' => 'General Post', 'status' => 'published', 'visibility' => 'public', 'published_at' => now()]);
        $this->actingAs($member)->postJson("/posts/{$post->id}/comments", ['body' => str_repeat('a', 2001)])->assertStatus(422);
        for ($i = 1; $i <= 19; $i++) $this->actingAs($member)->postJson("/posts/{$post->id}/comments", ['body' => "Comment {$i}"])->assertSuccessful();
        $this->actingAs($member)->postJson("/posts/{$post->id}/comments", ['body' => 'One too many'])->assertStatus(429);
    }
}
