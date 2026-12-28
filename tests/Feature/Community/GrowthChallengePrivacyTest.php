<?php

namespace Tests\Feature\Community;

use App\Models\Scenario;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class GrowthChallengePrivacyTest extends TestCase
{
    use RefreshDatabase;

    private function scenario(string $slug = 'delivery'): Scenario
    {
        return Scenario::create(['title' => 'A decision about delivery', 'slug' => $slug, 'summary' => 'Choose a first step.',
            'situation' => 'A deadline is approaching.', 'difficulty' => 'Intermediate', 'minutes' => 5, 'topics' => ['Delivery'],
            'known_facts' => [], 'focus' => 'Scope', 'status' => 'published', 'published_at' => now()->subMinute()]);
    }

    private function member(): User
    {
        return User::factory()->create(['status' => 'active', 'onboarding_step' => 3]);
    }

    public function test_private_draft_belongs_to_the_viewer_survives_reload_and_is_cleared_on_submission(): void
    {
        $this->withoutVite();
        $owner = $this->member();
        $other = $this->member();
        $s = $this->scenario();
        $path = '/scenarios/'.$s->slug;
        $this->actingAs($owner)->putJson("/scenarios/{$s->id}/response-draft", ['body' => 'My early notes', 'visibility' => 'private'])->assertOk();
        $this->get($path)->assertInertia(fn (Assert $p) => $p->where('draft.body', 'My early notes')->where('draft.visibility', 'private'));
        $this->actingAs($other)->get($path)->assertInertia(fn (Assert $p) => $p->where('draft', null));
        $this->actingAs($owner)->post("/scenarios/{$s->id}/responses", ['body' => 'My final private reasoning', 'visibility' => 'private'])->assertRedirect();
        $this->assertDatabaseCount('scenario_response_drafts', 0);
        $this->postJson("/scenarios/{$s->id}/responses", ['body' => 'A later private observation', 'visibility' => 'private'])->assertRedirect();
        $this->assertDatabaseCount('scenario_responses', 2);
        $this->get($path)->assertInertia(fn (Assert $p) => $p->where('ownAnswer.body', 'My final private reasoning')->where('ownAnswer.visibility', 'private')->where('draft', null)->where('responses.data.0.body', 'A later private observation'));
        $this->putJson("/scenarios/{$s->id}/response-draft", ['body' => 'Stale request', 'visibility' => 'public'])->assertConflict();
        $this->actingAs($other)->get($path)->assertInertia(fn (Assert $p) => $p->where('ownAnswer', null)->where('responses.total', 0));
        $this->get('/daily-challenge')->assertInertia(fn (Assert $p) => $p->where('scenarios.data.0.responses_count', 0)->where('progress.completed', 0));
    }

    public function test_public_and_anonymous_wall_unlocks_for_participants_and_strips_anonymous_identity(): void
    {
        $this->withoutVite();
        $owner = $this->member();
        $guestMember = $this->member();
        $s = $this->scenario();
        $this->actingAs($owner)->post("/scenarios/{$s->id}/responses", ['body' => 'Anonymous shared answer', 'visibility' => 'anonymous'])->assertRedirect();
        $this->actingAs($guestMember)->get('/scenarios/'.$s->slug)->assertInertia(fn (Assert $p) => $p->where('responses.total', 0));
        $this->post("/scenarios/{$s->id}/responses", ['body' => 'My visible answer', 'visibility' => 'public'])->assertRedirect();
        $this->get('/scenarios/'.$s->slug)->assertInertia(function (Assert $p) {
            $p->where('responses.total', 2)->where('responses.data', function ($rows) {
                $row = collect($rows)->firstWhere('visibility', 'anonymous');

                return $row !== null && $row['body'] === 'Anonymous shared answer' && ! isset($row['user']) && ! isset($row['user_id']) && ! $row['viewer_is_author'] && ! isset($row['ai_feedback']);
            });
        });
    }

    public function test_private_answers_cannot_receive_replies_or_reactions_from_other_members(): void
    {
        $this->withoutVite();
        $s = $this->scenario();
        $owner = $this->member();
        $other = $this->member();
        $answer = $s->responses()->create(['user_id' => $owner->id, 'body' => 'Private content', 'visibility' => 'private']);
        $this->actingAs($other)->postJson("/scenarios/{$s->id}/responses", ['body' => 'Not allowed', 'parent_id' => $answer->id])->assertUnprocessable();
        $this->postJson("/scenarios/{$s->id}/responses/{$answer->id}/reactions", ['type' => 'like'])->assertNotFound();
        $this->assertDatabaseCount('scenario_response_reactions', 0);
        $this->assertDatabaseCount('scenario_responses', 1);
    }

    public function test_legacy_discussions_remain_public_but_protected_answers_do_not_leak(): void
    {
        $this->withoutVite();
        $scenario = $this->scenario();
        $author = $this->member();
        $scenario->responses()->create(['user_id' => $author->id, 'body' => 'A legacy discussion']);
        $scenario->responses()->create(['user_id' => $author->id, 'body' => 'A private thought', 'visibility' => 'private']);
        $scenario->responses()->create(['user_id' => $author->id, 'body' => 'An anonymous thought', 'visibility' => 'anonymous']);
        $this->get('/scenarios/'.$scenario->slug)->assertInertia(fn (Assert $p) => $p
            ->where('responses.total', 1)->where('responses.data.0.body', 'A legacy discussion')
            ->where('ownAnswer', null)->where('draft', null));
    }

    public function test_filters_progress_and_week_use_real_published_records(): void
    {
        $this->travelTo(now('UTC')->setDate(2026, 12, 19)->setTime(8, 30));
        $this->withoutVite();
        $s = $this->scenario();
        $other = $this->scenario('future-launch');
        $other->update(['published_at' => now()->addDay(), 'difficulty' => 'Advanced']);
        $u = $this->member();
        $s->responses()->create(['user_id' => $u->id, 'body' => 'A practice response', 'visibility' => 'private', 'ai_score' => 0]);
        $this->get('/daily-challenge')->assertInertia(fn (Assert $p) => $p
            ->missing('scenarios.data.0.viewer_completed')->missing('scenarios.data.0.viewer_score'));
        $this->actingAs($this->member())->get('/daily-challenge')->assertInertia(fn (Assert $p) => $p
            ->where('scenarios.data.0.viewer_completed', false)->where('scenarios.data.0.viewer_score', null));
        $this->actingAs($u)->get('/daily-challenge?level=Intermediate&completion=completed')->assertInertia(fn (Assert $p) => $p->where('scenarios.total', 1)->where('scenarios.data.0.viewer_completed', true)
            ->where('scenarios.data.0.responses_count', 0)->where('levels', ['Intermediate'])->where('featured.slug', $s->slug)->has('week', (int) now('Asia/Dhaka')->startOfMonth()->subMonths(5)->diffInDays(now('Asia/Dhaka')->startOfMonth()->addMonth()))->where('week.'.(int) now('Asia/Dhaka')->startOfMonth()->subMonths(5)->diffInDays(now('Asia/Dhaka')->startOfDay()).'.completed', true)->where('scenarios.data.0.viewer_score', 0)->where('scenarios.per_page', 9)->where('progress.completed', 1)->where('progress.average', 0)->where('progress.streak', 1));
        $this->get('/daily-challenge?completion=incomplete')->assertInertia(fn (Assert $p) => $p->where('scenarios.total',0));
    }
}
