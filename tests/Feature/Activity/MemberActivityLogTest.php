<?php

namespace Tests\Feature\Activity;

use App\Domain\Activity\Queries\MemberActivityFeed;
use App\Models\Post;
use App\Models\Comment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class MemberActivityLogTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    private function member(): User
    {
        $user = User::factory()->create(['onboarding_step' => 3]);
        config()->set('pmwaypoint.temporary_paid_access_enabled', true);
        DB::table('temporary_memberships')->insert(['user_id' => $user->id, 'plan_code' => 'plus', 'months' => 1, 'starts_at' => now(), 'ends_at' => now()->addMonthNoOverflow(), 'created_at' => now(), 'updated_at' => now()]);
        return $user;
    }

    private function createPost(User $author, string $title = 'Project kickoff checklist'): Post
    {
        return Post::create([
            'author_id' => $author->id,
            'title' => $title,
            'body' => 'Scope, schedule and stakeholder mapping',
            'visibility' => 'public',
            'status' => 'published',
            'published_at' => now(),
        ]);
    }

    public function test_only_the_current_member_can_view_their_own_activity(): void
    {
        $member = $this->member();
        $other = $this->member();
        $mine = $this->createPost($member, 'My project');
        $this->createPost($other, 'Not my project');

        $this->get('/activity-log')->assertRedirect('/login');
        $this->actingAs($member)->get('/activity-log')->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('account/ActivityLog')
                ->has('activity.items', 1)
                ->where('activity.items.0.id', 'post:'.$mine->id)
                ->where('activity.items.0.detail', 'My project')
                ->etc());
        $this->actingAs($other)->get('/activity-log?type=post')->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('activity.items', 1)
                ->where('activity.items.0.detail', 'Not my project')
                ->etc());
    }

    public function test_filters_and_pagination_are_bounded_and_ordered(): void
    {
        $member = $this->member();
        for ($i = 1; $i <= 15; $i++) {
            $post = $this->createPost($member, 'Activity '.$i);
            $post->forceFill(['created_at' => now()->subMinutes($i), 'published_at' => now()->subMinutes($i)])->save();
        }
        $feed = app(MemberActivityFeed::class);
        $first = $feed->page($member->id, 'post');
        $this->assertCount(12, $first['items']);
        $this->assertNotNull($first['nextCursor']);
        $second = $feed->page($member->id, 'post', cursor: $first['nextCursor']);
        $this->assertCount(3, $second['items']);
        $this->assertNull($second['nextCursor']);
        $this->assertEmpty(array_intersect(array_column($first['items'], 'id'), array_column($second['items'], 'id')));
        $this->assertSame('Activity 1', $first['items'][0]['detail']);
        $oldest = $feed->page($member->id, 'post', sort: 'oldest');
        $this->assertSame('Activity 15', $oldest['items'][0]['detail']);
    }

    public function test_exam_and_post_activity_can_be_combined_with_text_details(): void
    {
        $member = $this->member();
        $this->createPost($member, 'Published update');

        $attemptId = DB::table('pmp_exam_attempts')->insertGetId([
            'user_id' => $member->id,
            'status' => 'completed',
            'mode' => 'focused',
            'question_ids' => json_encode([]),
            'total_questions' => 15,
            'correct_count' => 12,
            'started_at' => now()->subHour(),
            'expires_at' => now()->addHour(),
            'finished_at' => now()->subMinute(),
            'created_at' => now()->subHour(),
            'updated_at' => now(),
        ]);

        // The mixed feed must never return another member's exam attempts.
        $other = $this->member();
        DB::table('pmp_exam_attempts')->insert([
            'user_id' => $other->id,
            'status' => 'completed',
            'mode' => 'focused',
            'question_ids' => json_encode([]),
            'total_questions' => 10,
            'correct_count' => 9,
            'started_at' => now()->subHour(),
            'expires_at' => now()->addHour(),
            'finished_at' => now()->subMinute(),
            'created_at' => now()->subHour(),
            'updated_at' => now(),
        ]);

        $rows = app(MemberActivityFeed::class)->page($member->id)['items'];

        $this->assertCount(2, $rows);
        $this->assertContains('Published update', array_column($rows, 'detail'));
        $exam = collect($rows)->firstWhere('id', 'exam:'.$attemptId);
        $this->assertNotNull($exam);
        $this->assertSame('Focused PMP practice', $exam['detail']);
        $this->assertSame(80, $exam['score']);
        $this->assertSame('target', $exam['target']);
    }

    public function test_unknown_numeric_exam_mode_is_not_mislabelled_as_full_mock(): void
    {
        $member = $this->member();
        $attemptId = DB::table('pmp_exam_attempts')->insertGetId([
            'user_id' => $member->id,
            'status' => 'completed',
            'mode' => '1',
            'question_ids' => json_encode([]),
            'total_questions' => 10,
            'correct_count' => 8,
            'started_at' => now()->subHour(),
            'expires_at' => now()->addHour(),
            'finished_at' => now()->subMinute(),
            'created_at' => now()->subHour(),
            'updated_at' => now(),
        ]);

        $rows = app(MemberActivityFeed::class)->page($member->id, 'exam')['items'];

        $this->assertCount(1, $rows);
        $this->assertSame('exam:'.$attemptId, $rows[0]['id']);
        $this->assertSame('PMP exam attempt', $rows[0]['detail']);
    }

    public function test_clear_requires_exact_confirmation_and_is_private_idempotent(): void
    {
        $this->travelTo(now()->startOfSecond());
        $member = $this->member();
        $other = $this->member();
        $post = $this->createPost($member);
        $otherPost = $this->createPost($other);
        $comment = Comment::create(['post_id' => $otherPost->id, 'author_id' => $member->id, 'body' => 'Member reply', 'check_status' => 'approved']);
        $attemptId = DB::table('pmp_exam_attempts')->insertGetId([
            'user_id' => $member->id, 'status' => 'completed', 'mode' => 'focused',
            'question_ids' => json_encode([]), 'total_questions' => 10, 'correct_count' => 8,
            'started_at' => now()->subHour(), 'expires_at' => now()->addHour(), 'finished_at' => now()->subMinute(),
            'created_at' => now()->subHour(), 'updated_at' => now(),
        ]);
        $requestId = (string) Str::uuid();
        $this->deleteJson('/activity-log/history', ['confirmation' => 'CLEAR', 'request_id' => $requestId])->assertUnauthorized();
        $this->actingAs($member)->deleteJson('/activity-log/history', ['request_id' => $requestId])->assertUnprocessable();
        $this->deleteJson('/activity-log/history', ['confirmation' => 'clear', 'request_id' => $requestId])->assertUnprocessable();
        $this->deleteJson('/activity-log/history', ['confirmation' => ' CLEAR ', 'request_id' => $requestId])->assertUnprocessable();
        $this->assertDatabaseCount('activity_audit_events', 0);
        $this->assertDatabaseCount('member_activity_visibility', 0);
        $payload = ['confirmation' => 'CLEAR', 'request_id' => $requestId, 'user_id' => $other->id];
        $this->deleteJson('/activity-log/history', $payload)->assertOk()->assertJsonPath('activity.items.0.type', 'clear');
        // Even a record created in the same second as clear must remain visible.
        $new = $this->createPost($member, 'New activity after clear');
        $this->deleteJson('/activity-log/history', $payload)->assertOk();
        $this->assertDatabaseHas('posts', ['id' => $post->id, 'deleted_at' => null]);
        $this->assertDatabaseHas('posts', ['id' => $otherPost->id, 'deleted_at' => null]);
        $this->assertDatabaseHas('comments', ['id' => $comment->id, 'deleted_at' => null]);
        $this->assertDatabaseHas('pmp_exam_attempts', ['id' => $attemptId, 'status' => 'completed']);
        $this->assertDatabaseCount('member_activity_visibility', 1);
        $this->assertDatabaseCount('activity_audit_events', 1);
        $this->assertDatabaseHas('activity_audit_events', ['actor_id' => $member->id, 'member_id' => $member->id, 'event' => 'history_cleared']);
        $feed = app(MemberActivityFeed::class);
        $this->assertSame(['post:'.$new->id, 'clear:'.DB::table('activity_audit_events')->value('id')], array_column($feed->page($member->id)['items'], 'id'));
        $this->assertCount(1, $feed->page($other->id)['items']);
        $this->assertCount(5, $feed->page($member->id, audit: true)['items']);
        $this->assertCount(1, $feed->page($member->id, 'clear')['items']);
    }

    public function test_admin_audit_retains_original_activity_and_deletion_actor(): void
    {
        $member = $this->member();
        $other = $this->member();
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $post = $this->createPost($member);
        $comment = Comment::create(['post_id' => $post->id, 'author_id' => $member->id, 'body' => 'Original comment', 'check_status' => 'approved']);
        $this->actingAs($other)->deleteJson('/posts/'.$post->id)->assertForbidden();
        $this->deleteJson('/posts/'.$post->id.'/comments/'.$comment->id)->assertForbidden();
        $this->get('/pmwayadmin/audit-log')->assertForbidden();
        $this->actingAs($member)->deleteJson('/activity-log/history', ['confirmation' => 'CLEAR', 'request_id' => (string) Str::uuid()])->assertOk();
        $this->deleteJson('/posts/'.$post->id.'/comments/'.$comment->id)->assertOk();
        $this->deleteJson('/posts/'.$post->id, ['confirmation' => 'DELETE'])->assertOk();
        $this->assertSoftDeleted('comments', ['id' => $comment->id]);
        $this->assertSoftDeleted('posts', ['id' => $post->id]);
        $this->assertDatabaseHas('activity_audit_events', ['actor_id' => $member->id, 'member_id' => $member->id, 'event' => 'comment_deleted', 'subject_id' => $comment->id]);
        $this->assertDatabaseHas('activity_audit_events', ['actor_id' => $member->id, 'member_id' => $member->id, 'event' => 'post_deleted', 'subject_id' => $post->id]);
        $this->actingAs($admin)->get('/pmwayadmin/audit-log?member='.$member->id)->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('admin/ActivityAuditLog')
                ->where('memberId', $member->id)->has('events.data', 3)->has('activity.items', 3)->etc());
        $ids = array_column(app(MemberActivityFeed::class)->page($member->id, audit: true)['items'], 'id');
        $this->assertContains('post:'.$post->id, $ids);
        $this->assertContains('reply:'.$comment->id, $ids);
    }

    public function test_separate_clear_requests_are_audited_but_only_latest_is_visible_to_member(): void
    {
        $member = $this->member();
        $this->actingAs($member)->deleteJson('/activity-log/history', ['confirmation' => 'CLEAR', 'request_id' => (string) Str::uuid()])->assertOk();
        $this->deleteJson('/activity-log/history', ['confirmation' => 'CLEAR', 'request_id' => (string) Str::uuid()])->assertOk();
        $this->assertDatabaseCount('activity_audit_events', 2);
        $this->assertCount(1, app(MemberActivityFeed::class)->page($member->id)['items']);
        $this->assertCount(2, app(MemberActivityFeed::class)->page($member->id, audit: true)['items']);
    }

    public function test_invalid_filters_and_cursor_are_rejected(): void
    {
        $member = $this->member();
        $this->actingAs($member)->get('/activity-log?type=arbitrary')->assertSessionHasErrors('type');
        $this->actingAs($member)->getJson('/activity-log/entries?cursor=malformed')->assertStatus(422);
    }
}
