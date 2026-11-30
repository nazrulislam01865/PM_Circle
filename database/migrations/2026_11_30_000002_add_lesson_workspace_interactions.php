<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('learning_lesson_checks', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_id')->constrained('learning_courses')->cascadeOnDelete();
            $table->string('lesson_key', 64);
            $table->foreignId('question_id')->constrained('learning_course_questions')->cascadeOnDelete();
            $table->string('question_version', 64);
            $table->string('option', 1);
            $table->timestamps();
            $table->unique(['user_id','course_id','lesson_key','question_id'], 'lesson_checks_identity');
        });
        Schema::create('learning_lesson_cues', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_id')->constrained('learning_courses')->cascadeOnDelete();
            $table->string('lesson_key', 64);
            $table->string('card_key', 64);
            $table->timestamp('due_at')->nullable();
            $table->timestamps();
            $table->unique(['user_id','course_id','lesson_key','card_key'], 'lesson_cues_identity');
        });
        Schema::create('learning_lesson_recommendations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_id')->constrained('learning_courses')->cascadeOnDelete();
            $table->string('lesson_ref', 64);
            $table->timestamps();
            $table->unique(['course_id','lesson_ref','user_id'], 'lesson_recommendations_identity');
        });
        Schema::create('learning_lesson_comments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_id')->constrained('learning_courses')->cascadeOnDelete();
            $table->string('lesson_ref', 64);
            $table->foreignId('parent_id')->nullable()->constrained('learning_lesson_comments')->cascadeOnDelete();
            $table->text('body');
            $table->string('status', 20)->default('pending');
            $table->uuid('version');
            $table->timestamps();
            $table->index(['course_id','lesson_ref','id'], 'lesson_comments_feed');
        });
        Schema::create('learning_lesson_reviews', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_id')->constrained('learning_courses')->cascadeOnDelete();
            $table->string('lesson_ref', 64);
            $table->unsignedSmallInteger('rating');
            $table->text('body')->nullable();
            $table->string('status', 20)->default('pending');
            $table->uuid('version');
            $table->timestamps();
            $table->unique(['course_id','lesson_ref','user_id'], 'lesson_reviews_identity');
            $table->index(['course_id','lesson_ref','id'], 'lesson_reviews_feed');
        });
        Schema::create('learning_lesson_annotations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_id')->constrained('learning_courses')->cascadeOnDelete();
            $table->string('lesson_key', 64);
            $table->string('kind', 20);
            $table->unsignedInteger('start_offset')->nullable();
            $table->text('quote');
            $table->text('body')->nullable();
            $table->foreignId('comment_id')->nullable()->constrained('learning_lesson_comments')->nullOnDelete();
            $table->timestamps();
            $table->index(['user_id','course_id','lesson_key'], 'lesson_annotations_owner');
            $table->unique(['user_id','course_id','lesson_key','comment_id'], 'lesson_saved_comment_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('learning_lesson_annotations');
        Schema::dropIfExists('learning_lesson_reviews');
        Schema::dropIfExists('learning_lesson_comments');
        Schema::dropIfExists('learning_lesson_recommendations');
        Schema::dropIfExists('learning_lesson_cues');
        Schema::dropIfExists('learning_lesson_checks');
    }
};
