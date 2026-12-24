<?php

namespace Tests\Feature\Security;

use App\Domain\AI\Services\AiBudgetThreshold;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class ReleaseBudgetThresholdTest extends TestCase
{
    use RefreshDatabase;

    public function test_threshold_notifies_only_active_admin_once_after_committed_crossing(): void
    {
        $admin = User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]);
        $member = User::factory()->create(['is_admin' => false]);
        config(['pm-ai.budget_alert_percent' => 80]);
        $notify = fn ($before, $after) => AiBudgetThreshold::onReservation('global', '2026-12-24', 10, $before, $after);

        DB::transaction(fn () => $notify(1, 7));
        $this->assertDatabaseMissing('notifications', ['type' => 'ai_health']);
        DB::beginTransaction();
        $notify(7, 9);
        DB::rollBack();
        $this->assertDatabaseMissing('notifications', ['type' => 'ai_health']);
        DB::transaction(fn () => $notify(7, 8));
        DB::transaction(fn () => $notify(7, 8));
        $this->assertSame(1, DB::table('notifications')->where('type', 'ai_health')->where('notifiable_id', $admin->id)->count());
        $this->assertDatabaseMissing('notifications', ['type' => 'ai_health','notifiable_id' => $member->id]);
    }
}
