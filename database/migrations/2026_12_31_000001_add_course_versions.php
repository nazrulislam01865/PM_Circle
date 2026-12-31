<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Published course versions, unpublished library edits, and which updated lessons a learner has opened. New tables only. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('learning_course_versions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('course_id')->constrained('learning_courses')->cascadeOnDelete();
            $table->unsignedInteger('version');
            $table->string('source', 10)->default('library');
            $table->foreignId('release_id')->nullable()->constrained('ai_course_releases')->nullOnDelete();
            $table->string('title', 180);
            $table->unsignedInteger('lesson_count')->default(0);
            $table->json('snapshot');
            // Lesson keys of this version, so notes on older text can name their lesson.
            $table->json('lesson_keys');
            $table->json('changes')->nullable();
            $table->string('note', 1000)->nullable();
            $table->boolean('notified')->default(false);
            $table->text('override_reason')->nullable();
            $table->foreignId('published_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('published_at');
            $table->timestamps();
            $table->unique(['course_id', 'version']);
            $table->index(['course_id', 'published_at']);
        });

        Schema::create('learning_course_edits', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('course_id')->unique()->constrained('learning_courses')->cascadeOnDelete();
            $table->json('payload');
            $table->unsignedInteger('base_version')->default(1);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('learning_course_lesson_views', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_id')->constrained('learning_courses')->cascadeOnDelete();
            $table->string('lesson_ref', 64);
            $table->unsignedInteger('version');
            $table->timestamp('seen_at');
            $table->unique(['user_id', 'course_id', 'lesson_ref'], 'lesson_views_identity');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('learning_course_lesson_views');
        Schema::dropIfExists('learning_course_edits');
        Schema::dropIfExists('learning_course_versions');
    }
};
