<?php

namespace Tests\Feature\Navigation;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class MemberHeaderAvatarTest extends TestCase
{
    use RefreshDatabase;

    public function test_avatar_is_shared_on_member_and_exam_routes(): void
    {
        $this->withoutVite();
        config()->set('pmwaypoint.temporary_paid_access_enabled', true);
        config()->set('pm-ai.enabled', false);
        config()->set('pm-pmp.ai_help_enabled', false);
        $member = User::factory()->create(['onboarding_step' => 3]);
        $member->profile()->create(['avatar_path' => '/storage/profile-avatars/member-test.webp']);
        DB::table('temporary_memberships')->insert([
            'user_id' => $member->id, 'plan_code' => 'plus', 'months' => 1, 'starts_at' => now(), 'ends_at' => now()->addMonthNoOverflow(),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $this->actingAs($member);
        $url = '/profile-media/avatar/member-test.webp';

        foreach (['/dashboard', '/dashboard/learning/my-learning', '/dashboard/daily-challenge', '/learning', '/community', '/members', '/settings/account', '/settings/profile'] as $route) {
            $this->get($route)->assertOk()->assertInertia(fn ($page) => $page
                ->where('auth.user.id', $member->id)
                ->where('auth.user.avatar_path', $url));
        }

        $this->get('/exams/pmp')->assertOk()->assertInertia(fn ($page) => $page
            ->where('auth.user.avatar_path', $url)
            ->where('shell.member.id', $member->id)
            ->where('shell.member.avatar_path', $url));

        $member->profile()->update(['avatar_path' => null]);
        $this->actingAs($member->fresh())->get('/exams/pmp')->assertOk()->assertInertia(fn ($page) => $page
            ->where('auth.user.avatar_path', null)
            ->where('shell.member.avatar_path', null));
    }
}
