<?php

namespace Tests\Feature\Billing;

use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\Attributes\PreserveGlobalState;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class MembershipResolverQueryTest extends TestCase
{
    // Deliberately not RefreshDatabase: its surrounding transaction disables memoization.
    use DatabaseTruncation;

    #[RunInSeparateProcess]
    #[PreserveGlobalState(false)]
    public function test_cached_free_and_grant_recalculate_exactly_at_scheduled_start_and_end(): void
    {
        config()->set('pmwaypoint.complimentary_access_suspended', false);
        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-01-01 00:00:00', 'UTC'));
        $this->seed(\Database\Seeders\PlanSeeder::class);
        $member = User::factory()->create();
        $plan = \App\Models\Plan::create(['name'=>'Team','code'=>'team','active'=>true]);
        $plan->forceFill(['first_published_at'=>now()])->save();
        DB::table('temporary_memberships')->insert(['user_id'=>$member->id,'plan_code'=>'team','months'=>1,
            'starts_at'=>now()->addDay(), 'ends_at'=>now()->addDays(4),'created_at'=>now(),'updated_at'=>now()]);
        $price = DB::table('plan_prices')->join('plans','plans.id','=','plan_prices.plan_id')->where('plans.code','plus')->value('plan_prices.id');
        DB::table('subscriptions')->insert(['user_id'=>$member->id,'plan_price_id'=>$price,'status'=>'active','cancel_at_term_end'=>false,
            'starts_at'=>now()->addDays(2),'ends_at'=>now()->addDays(3),'created_at'=>now(),'updated_at'=>now()]);
        $plans = app(CurrentMemberPlan::class);
        $this->assertSame(0, DB::transactionLevel());
        foreach (['free','team','plus','team','free'] as $code) {
            $this->assertSame($code,$plans->code($member));
            $this->assertSame($code,$plans->code($member));
            $this->travel(1)->day();
        }
    }

    #[RunInSeparateProcess]
    #[PreserveGlobalState(false)]
    public function test_repeated_nontransactional_membership_reads_are_memoized_per_user(): void
    {
        config()->set('pmwaypoint.complimentary_access_suspended', false);
        $member = User::factory()->create();
        $other = User::factory()->create();
        DB::table('temporary_memberships')->insert([
            'user_id' => $member->id, 'plan_code' => 'pro', 'months' => 1,
            'starts_at' => now()->subDay(), 'ends_at' => now()->addDays(29),
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $plans = app(CurrentMemberPlan::class);
        $this->assertSame(0, DB::transactionLevel());
        DB::enableQueryLog();
        DB::flushQueryLog();
        try {
            for ($i = 0; $i < 4; $i++) {
                $this->assertSame('pro', app(CurrentMemberPlan::class)->code($member));
            }
            $this->assertCount(1, DB::getQueryLog());
            $this->assertSame('free', $plans->code($other));
            $this->assertCount(2, DB::getQueryLog());
            $plans->forget($member->id);
            $this->assertSame('pro', $plans->code($member));
            $this->assertCount(3, DB::getQueryLog());
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
        // A positive cached result must not outlive its term, even within one scope.
        $this->travel(30)->days();
        $this->assertSame('free', $plans->code($member));
        $this->travelBack();
        $plans->forget($member->id);
        $this->assertSame('pro', $plans->code($member));
        DB::transaction(function () use ($plans, $member): void {
            DB::table('temporary_memberships')->where('user_id', $member->id)->update(['ends_at' => now()]);
            $this->assertSame('free', $plans->code($member));
        });
        $this->assertSame('free', $plans->code($member));
    }
}
