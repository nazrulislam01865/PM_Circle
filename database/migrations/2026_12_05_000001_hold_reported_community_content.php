<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Keep an unresolved report reviewable even if its reporter closes their account.
        DB::statement('DROP INDEX community_post_report_unique');
        DB::statement('DROP INDEX community_comment_report_unique');
        Schema::table('post_reports', function (Blueprint $table): void {
            $table->dropForeign(['reporter_id']);
            $table->foreignId('reporter_id')->nullable()->change();
            $table->foreign('reporter_id')->references('id')->on('users')->nullOnDelete();
        });
        DB::statement('CREATE UNIQUE INDEX community_post_report_unique ON post_reports (post_id, reporter_id) WHERE comment_id IS NULL');
        DB::statement('CREATE UNIQUE INDEX community_comment_report_unique ON post_reports (comment_id, reporter_id) WHERE comment_id IS NOT NULL');
        Schema::table('posts', fn (Blueprint $table) => $table->index('image_path', 'community_post_image_path_idx'));

        // Earlier reports created a personal hide with the same timestamp. Remove only
        // matching legacy auto-hides; older independent personal hides remain untouched.
        DB::table('post_hides')->whereExists(fn ($q) => $q->selectRaw('1')->from('post_reports')
            ->whereColumn('post_reports.post_id', 'post_hides.post_id')
            ->whereColumn('post_reports.reporter_id', 'post_hides.user_id')
            ->whereColumn('post_reports.created_at', 'post_hides.created_at')
            ->whereNull('post_reports.comment_id')->where('post_reports.status', 'pending'))->delete();


    }

    public function down(): void
    {
        // This migration also preserves existing report history and legacy hide cleanup.
        throw new RuntimeException('Restore the pre-deployment database backup to reverse the community report migration.');
    }
};
