<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        // Direct imports keep their one-call max_output_tokens. Finalized requests
        // use measured output_tokens, so they need neither a rewrite nor a backfill.
        Schema::table('ai_requests', function (Blueprint $table): void {
            $table->unsignedInteger('member_period_output_hold')->nullable();
        });
        DB::table('ai_requests')->whereNotNull('user_id')->whereNull('member_period_output_hold')
            ->whereNotIn('status', ['completed','failed','cancelled'])->where('feature_code', '!=', 'resume_extract')
            ->select('id','feature_code','max_output_tokens','routing_snapshot')->chunkById(200, function ($rows): void {
                foreach ($rows as $row) {
                    $perScreen = 512; // Built-in classifier ceiling on this release.
                    foreach (json_decode((string) $row->routing_snapshot, true) ?: [] as $route) {
                        $perScreen = max($perScreen, (int) ($route['safety_output_tokens'] ?? 0));
                    }
                    // Existing in-flight jobs did not snapshot the PMP moderation switch.
                    // Cover the upper bound until their actual settlement; no credits change.
                    DB::table('ai_requests')->where('id', $row->id)->whereNull('member_period_output_hold')
                        ->update(['member_period_output_hold' => (int) $row->max_output_tokens + 2 * $perScreen]);
                }
            });
    }

    public function down(): void
    {
        Schema::table('ai_requests', fn (Blueprint $table) => $table->dropColumn('member_period_output_hold'));
    }
};
