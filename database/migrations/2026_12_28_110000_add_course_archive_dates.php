<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        foreach (['learning_courses', 'ai_course_drafts'] as $table) {
            Schema::table($table, fn (Blueprint $blueprint) => $blueprint->timestamp('archived_at')->nullable());
        }
        // Earlier releases used only is_published=false. Restore enrolled access only where
        // retained release history proves that there is an archived release and no live one.
        DB::table('learning_courses')->where('is_published', false)->whereNull('deleted_at')
            ->whereIn('id', DB::table('ai_course_releases')->whereNotNull('archived_at')->whereNotNull('learning_course_id')->select('learning_course_id'))
            ->whereNotIn('id', DB::table('ai_course_releases')->whereNull('archived_at')->whereNotNull('learning_course_id')->select('learning_course_id'))
            ->update(['archived_at' => now()]);
    }

    public function down(): void
    {
        foreach (['learning_courses', 'ai_course_drafts'] as $table) {
            Schema::table($table, fn (Blueprint $blueprint) => $blueprint->dropColumn('archived_at'));
        }
    }
};
