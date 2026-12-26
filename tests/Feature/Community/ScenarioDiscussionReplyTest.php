<?php

namespace Tests\Feature\Community;

use App\Domain\DailyChallenge\Jobs\QueueDailyChallengeReview;
use App\Models\Scenario;
use App\Models\ScenarioResponse;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

final class ScenarioDiscussionReplyTest extends TestCase
{
    use RefreshDatabase;

    private function scenario(string $status = 'published'): Scenario
    {
        return Scenario::create([
            'slug' => 'reply-test-'.str_replace('.', '', (string) microtime(true)),
            'title' => 'Scenario discussion',
            'summary' => 'Example',
            'situation' => 'A stakeholder requests a change',
            'known_facts' => [],
            'topics' => [],
            'focus' => 'Change control',
            'status' => $status,
            'published_at' => now(),
        ]);
    }

    private function member(): User
    {
        return User::factory()->create(['onboarding_step' => 3, 'status' => 'active']);
    }

    public function test_json_reply_uses_existing_root_thread_and_returns_safe_public_user_fields(): void
    {
        $author = $this->member();
        $author->profile()->create(['visibility' => 'private', 'role' => 'Private role', 'avatar_path' => 'private.png']);
        $scenario = $this->scenario();
        $parent = ScenarioResponse::create([
            'scenario_id' => $scenario->id, 'user_id' => $author->id,
            'body' => 'Top-level discussion answer',
        ]);

        $this->actingAs($author)->postJson("/scenarios/{$scenario->id}/responses", [
            'parent_id' => $parent->id,
            'body' => 'Here is a thoughtful reply',
        ])->assertCreated()
            ->assertJsonPath('reply.body', 'Here is a thoughtful reply')
            ->assertJsonPath('reply.user.id', $author->id)
            ->assertJsonPath('reply.user.profile', null)
            ->assertJsonPath('reply.reactions_count', 0);

        $this->assertDatabaseHas('scenario_responses', [
            'scenario_id' => $scenario->id, 'parent_id' => $parent->id,
            'user_id' => $author->id, 'body' => 'Here is a thoughtful reply',
        ]);
    }

    public function test_nested_reply_receives_its_own_reaction_and_is_visible_on_discussion_page(): void
    {
        // This HTTP test asserts Inertia data; frontend bundle coverage runs separately.
        $this->withoutVite();
        $author = $this->member();
        $scenario = $this->scenario();
        $parent = $scenario->responses()->create(['user_id' => $author->id, 'body' => 'A main response']);
        $reply = $scenario->responses()->create([
            'user_id' => $author->id, 'parent_id' => $parent->id, 'body' => 'A reply',
        ]);

        $this->actingAs($author)->postJson("/scenarios/{$scenario->id}/responses/{$reply->id}/reactions", [
            'type' => 'love',
        ])->assertOk()->assertJsonPath('reaction', 'love')->assertJsonPath('count', 1);

        $this->actingAs($author)->get("/scenarios/{$scenario->slug}")->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('responses.data.0.replies.0.reactions_count', 1)
                ->where('responses.data.0.replies.0.reactions.0.type', 'love'));
    }

    public function test_closed_scenario_reaction_is_idempotent_and_keeps_bookmark(): void
    {
        $member = $this->member();
        $scenario = $this->scenario('closed');
        $url = "/scenarios/{$scenario->id}/reactions";
        $this->actingAs($member)->post("/scenarios/{$scenario->id}/bookmark");
        $this->postJson($url, ['type' => 'like'])->assertOk()->assertJsonPath('count', 1);
        $this->postJson($url, ['type' => 'like'])->assertOk()->assertJsonPath('count', 1);
        $this->postJson($url, ['type' => 'love'])->assertOk()->assertJsonPath('reaction', 'love')->assertJsonPath('count', 1);
        $this->deleteJson($url)->assertOk()->assertJsonPath('count', 0);
        $this->deleteJson($url)->assertOk()->assertJsonPath('count', 0);
        $this->assertDatabaseHas('scenario_reactions', ['scenario_id' => $scenario->id, 'user_id' => $member->id, 'type' => 'save']);
        $this->assertDatabaseMissing('scenario_reactions', ['scenario_id' => $scenario->id, 'user_id' => $member->id, 'type' => 'love']);
    }

    public function test_cannot_reply_to_a_reply_or_a_closed_discussion(): void
    {
        $author = $this->member();
        $scenario = $this->scenario();
        $parent = $scenario->responses()->create(['user_id' => $author->id, 'body' => 'A main response']);
        $reply = $scenario->responses()->create([
            'user_id' => $author->id, 'parent_id' => $parent->id, 'body' => 'A reply',
        ]);

        $this->actingAs($author)->postJson("/scenarios/{$scenario->id}/responses", [
            'parent_id' => $reply->id, 'body' => 'Third level is not permitted',
        ])->assertUnprocessable();

        $scenario->update(['status' => 'closed']);
        $this->actingAs($author)->postJson("/scenarios/{$scenario->id}/responses", [
            'parent_id' => $parent->id, 'body' => 'Too late',
        ])->assertNotFound();
    }

    public function test_member_answer_is_queued_for_assessment_but_nested_discussion_is_not(): void
    {
        Queue::fake();
        DB::table('daily_challenge_settings')->where('id', 1)->update(['auto_review' => true]);
        $author = $this->member();
        $scenario = $this->scenario();
        $scenario->update(['daily_slot' => now('Asia/Dhaka')->toDateString()]);
        $url = "/scenarios/{$scenario->id}/responses";

        $this->actingAs($author)->post($url, ['body' => 'I would discuss the scope options with the sponsor.', 'visibility' => 'public'])
            ->assertRedirect()->assertSessionHasNoErrors();
        $answer = $scenario->responses()->where('user_id', $author->id)->whereNull('parent_id')->sole();
        $this->assertSame('queued', $answer->ai_review_status);
        $this->assertNull($answer->ai_score);
        Queue::assertPushed(QueueDailyChallengeReview::class, fn ($job) => $job->responseId === $answer->id);

        $this->actingAs($this->member())->postJson($url, ['parent_id' => $answer->id, 'body' => 'A participant must first submit their own answer.'])->assertUnprocessable();
        $this->actingAs($author)->postJson($url, ['parent_id' => $answer->id, 'body' => 'Thanks for the additional context.'])->assertCreated();
        $reply = $scenario->responses()->where('parent_id', $answer->id)->sole();
        $this->assertNull($reply->ai_review_status);
        $this->assertNull($reply->ai_score);
        Queue::assertPushed(QueueDailyChallengeReview::class, 1);

        // Follow-ups persist on the same challenge without assessment, even at the full Unicode limit.
        $long = str_repeat('🙂', 10000);
        $this->post($url, ['body' => $long, 'visibility' => 'anonymous'])->assertSessionHasNoErrors()->assertRedirect();
        $later = $scenario->responses()->where('visibility', 'anonymous')->sole();
        $this->assertSame($long, $later->body);
        $this->assertNull($later->ai_review_status);
        $this->assertNull($later->ai_score);
        $this->postJson($url, ['body' => $long.'a', 'visibility' => 'public'])->assertUnprocessable()->assertJsonValidationErrors('body');
        Queue::assertPushed(QueueDailyChallengeReview::class, 1);
        $this->assertFalse(\App\Models\ScenarioResponse::hasPriorAnswer($scenario->id, $author->id, $answer->id));
        $this->assertTrue(\App\Models\ScenarioResponse::hasPriorAnswer($scenario->id, $author->id, $later->id));
        foreach (['daily_challenge_review', 'scenario_review', 'scenario_comment_review'] as $feature) {
            try {
                app(\App\Domain\AI\Services\AiSubjectContext::class)->resolve($author, $feature, ['response_id' => $later->id]);
                $this->fail('A follow-up must not be directly eligible for AI review.');
            } catch (\App\Domain\AI\Support\AiFailure $failure) {
                $this->assertSame('SUBJECT_NOT_ACCESSIBLE', $failure->safeCode);
            }
        }
        $answer->delete();
        $later->delete();
        $this->post($url, ['body' => 'Another comment after prior answers were removed.', 'visibility' => 'public'])
            ->assertSessionHasNoErrors()->assertRedirect();
        Queue::assertPushed(QueueDailyChallengeReview::class, 1);

        DB::table('daily_challenge_settings')->where('id', 1)->update(['auto_review' => false]);
        $member = $this->member();
        $this->actingAs($member)->post($url, ['body' => 'My assessment is independent of whether AI is available.', 'visibility' => 'private'])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->assertDatabaseHas('scenario_responses', ['user_id' => $member->id, 'parent_id' => null, 'ai_review_status' => null]);
        Queue::assertPushed(QueueDailyChallengeReview::class, 1);
    }

    public function test_assessment_data_is_visible_only_to_the_top_level_answer_author(): void
    {
        $this->withoutVite();
        $author = $this->member();
        $other = $this->member();
        $scenario = $this->scenario();
        $scenario->update(['daily_slot' => now('Asia/Dhaka')->toDateString()]);
        $answer = $scenario->responses()->create([
            'user_id' => $author->id, 'body' => 'Public answer A', 'ai_score' => 0,
            'ai_feedback' => ['strengths' => ['private feedback A']], 'ai_review_status' => 'completed',
        ]);
        $pending = $scenario->responses()->create([
            'user_id' => $other->id, 'body' => 'Public answer B', 'ai_review_status' => 'queued',
        ]);
        $pending->forceFill(['created_at' => now()->subMinute()])->save();
        $scenario->responses()->create([
            'user_id' => $other->id, 'parent_id' => $answer->id, 'body' => 'Public reply',
            'ai_score' => 7, 'ai_feedback' => ['strengths' => ['private legacy reply feedback']],
        ]);
        $url = '/scenarios/'.$scenario->slug;
        $private = ScenarioResponse::PRIVATE_ASSESSMENT_FIELDS;
        foreach ($private as $field) {
            $this->assertArrayNotHasKey($field, $answer->fresh()->toArray());
        }
        $this->get($url)->assertOk()->assertInertia(function ($page) use ($private) {
            $page->where('responses.data.0.body', 'Public answer A')->where('responses.data.1.body', 'Public answer B');
            foreach ($private as $field) {
                $page->missing('responses.data.0.'.$field)->missing('responses.data.1.'.$field)
                    ->missing('responses.data.0.replies.0.'.$field);
            }
        });
        foreach ([$url, '/dashboard/daily-challenge/'.$scenario->slug] as $route) {
            $result = $this->actingAs($author)->get($route)->assertOk();
            $this->assertStringContainsString('no-store', $result->headers->get('Cache-Control'));
            $result->assertInertia(function ($page) use ($private) {
                $page->where('responses.data.0.ai_score', 0)
                    ->where('responses.data.0.ai_feedback.strengths.0', 'private feedback A')
                    ->where('responses.data.0.ai_review_status', 'completed');
                foreach ($private as $field) {
                    $page->missing('responses.data.1.'.$field)->missing('responses.data.0.replies.0.'.$field);
                }
            });
            $this->actingAs($other)->get($route)->assertOk()->assertInertia(function ($page) use ($private) {
                $page->where('responses.data.1.ai_review_status', 'queued');
                foreach ($private as $field) {
                    $page->missing('responses.data.0.'.$field)->missing('responses.data.0.replies.0.'.$field);
                }
            });
        }
        $this->assertDatabaseHas('scenario_responses', ['id' => $answer->id, 'ai_score' => 0]);
    }

}
