<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $features = ['pmp_explain', 'pmp_followup', 'scenario_review', 'scenario_comment_review',
            'ask_ai', 'lesson_ai_assistant', 'interview_answer_review', 'resume_analyze', 'resume_rewrite'];

        DB::table('ai_features')->whereIn('code', $features)->whereNotNull('daily_limit')
            ->update(['daily_limit' => null, 'updated_at' => now()]);
        DB::table('ai_workspace_feature_routes')->whereIn('feature_code', $features)->whereNotNull('daily_usd')
            ->update(['daily_usd' => null, 'updated_at' => now()]);
    }

    public function down(): void
    {
        // Previous administrator-specific values cannot be inferred. Restore from backup if needed.
    }
};
