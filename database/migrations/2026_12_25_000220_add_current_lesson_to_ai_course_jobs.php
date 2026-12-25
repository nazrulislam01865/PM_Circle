<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** The lesson a running lesson-draft job is generating now, so the workspace can show it as in progress. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_course_jobs', function (Blueprint $table): void {
            $table->foreignId('current_lesson_id')->nullable()->after('lesson_id')->constrained('ai_course_lessons')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('ai_course_jobs', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('current_lesson_id');
        });
    }
};
