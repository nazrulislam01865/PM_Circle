<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('post_reports', function (Blueprint $table): void {
            $table->foreignId('comment_id')->nullable()->constrained('comments')->cascadeOnDelete();
            $table->text('decision_reason')->nullable();
            $table->dropUnique(['post_id', 'reporter_id']);
        });
        DB::statement('CREATE UNIQUE INDEX community_post_report_unique ON post_reports (post_id, reporter_id) WHERE comment_id IS NULL');
        DB::statement('CREATE UNIQUE INDEX community_comment_report_unique ON post_reports (comment_id, reporter_id) WHERE comment_id IS NOT NULL');
    }
    public function down(): void
    {
        if (DB::table('post_reports')->whereNotNull('comment_id')->exists() || DB::table('post_reports')->whereNotNull('decision_reason')->exists()) {
            throw new RuntimeException('Export community moderation records before rolling back this migration.');
        }
        DB::statement('DROP INDEX community_post_report_unique');
        DB::statement('DROP INDEX community_comment_report_unique');
        Schema::table('post_reports', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('comment_id');
            $table->dropColumn('decision_reason');
            $table->unique(['post_id', 'reporter_id']);
        });
    }
};
