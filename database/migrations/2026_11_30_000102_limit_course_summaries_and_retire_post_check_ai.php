<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('learning_courses')->select('id', 'summary', 'overview')->chunkById(200, function ($courses): void {
            foreach ($courses as $course) {
                $summary = (string) $course->summary;
                if (mb_strlen($summary) <= 500) {
                    continue;
                }
                $overview = (string) $course->overview;
                // Preserve any original material, including source attribution, in the full description.
                if (! str_contains($overview, $summary)) {
                    $overview = trim($overview) === '' ? $summary : $overview."\n\n".$summary;
                }
                DB::table('learning_courses')->where('id', $course->id)->update([
                    'summary' => rtrim(mb_substr($summary, 0, 499)).'…',
                    'overview' => $overview,
                ]);
            }
        });

        // Do not release content that was never approved or delete historical moderation evidence.
        $reason = 'Awaiting administrator review. Automated post checking was retired.';
        DB::table('posts')->whereIn('status', ['pending_check', 'check_error'])->update(['status' => 'pending_review', 'check_reason' => $reason]);
        DB::table('comments')->whereIn('check_status', ['pending_check', 'check_error'])->update(['check_status' => 'pending_review', 'check_reason' => $reason]);
        foreach (['learning_lesson_comments', 'learning_lesson_reviews'] as $table) {
            DB::table($table)->whereIn('status', ['pending', 'checking', 'error'])->update(['status' => 'restricted']);
        }
        foreach (['post_check_runs', 'comment_check_runs'] as $table) {
            DB::table($table)->where('status', 'queued')->update(['status' => 'failed', 'error_code' => 'FEATURE_RETIRED']);
        }
        DB::table('ai_workspace_credentials')->where('slot', 'post_check_api_key')->update(['enabled' => false]);
        DB::table('ai_workspace_slots')->where('slot', 'post_check_api_key')->update(['credential_id' => null]);
        DB::table('ai_workspace_feature_routes')->where('feature_code', 'feed_moderation')->update(['primary_credential_id' => null, 'backup_credential_id' => null]);
    }

    public function down(): void
    {
        // Intentionally irreversible: restoring retired checks or publishing held content is unsafe.
        // Restore a pre-deployment backup if a complete reversal is required.
    }
};
