<?php

use App\Domain\Community\Services\EngagementReconciliation;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('posts')->where('status', 'reported')->whereNull('deleted_at')
            ->update(['status' => 'published']);
        DB::table('comments')->where('check_status', 'reported')->whereNull('deleted_at')
            ->select('post_id')->distinct()->chunkById(100, function ($rows): void {
                $ids = $rows->pluck('post_id')->all();
                DB::table('comments')->whereIn('post_id', $ids)->whereNull('deleted_at')
                    ->where('check_status', 'reported')->update(['check_status' => 'approved',
                        'check_version' => DB::raw('COALESCE(check_version, 0) + 1')]);
                EngagementReconciliation::process($ids, false);
            }, 'post_id');
    }

    public function down(): void
    {
        throw new RuntimeException('Restore the pre-deployment backup to reverse this moderation migration.');
    }
};
