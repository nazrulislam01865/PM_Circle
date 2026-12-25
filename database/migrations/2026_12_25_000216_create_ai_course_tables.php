<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Admin AI course authoring: new tables only, plus first-view tracking on the learner course page. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_course_drafts', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title', 100)->default('');
            $table->string('topic', 60)->default('');
            $table->string('tier', 10)->default('Free');
            $table->string('level', 20)->default('Foundations');
            $table->string('audience', 180)->default('');
            $table->string('blurb', 280)->default('');
            $table->json('brief')->nullable();
            $table->string('stage', 16)->default('draft');
            $table->unsignedTinyInteger('step')->default(1);
            $table->json('qa')->nullable();
            $table->timestamp('confirm_facts_at')->nullable();
            $table->timestamp('confirm_learner_at')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('learning_course_id')->nullable()->constrained('learning_courses')->nullOnDelete();
            $table->unsignedBigInteger('published_release_id')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['stage', 'deleted_at']);
        });

        Schema::create('ai_course_lessons', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('draft_id')->constrained('ai_course_drafts')->cascadeOnDelete();
            $table->unsignedInteger('position');
            $table->uuid('uid');
            $table->string('title', 100);
            $table->string('module', 80);
            $table->string('outcome', 240)->default('');
            $table->unsignedSmallInteger('minutes')->default(5);
            $table->string('seed', 8)->default('manual');
            $table->json('content')->nullable();
            $table->json('starter')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['draft_id', 'uid']);
            $table->index(['draft_id', 'position']);
        });

        Schema::create('ai_course_jobs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('draft_id')->constrained('ai_course_drafts')->cascadeOnDelete();
            $table->foreignId('lesson_id')->nullable()->constrained('ai_course_lessons')->nullOnDelete();
            $table->string('step', 8);
            $table->string('status', 20)->default('queued');
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->unsignedInteger('estimate_tokens')->default(0);
            $table->unsignedInteger('actual_tokens')->default(0);
            $table->unsignedBigInteger('ai_request_id')->nullable()->index();
            $table->string('error_code', 64)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();
            $table->index(['draft_id', 'id']);
            $table->index(['status', 'id']);
        });

        Schema::create('ai_course_releases', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('draft_id')->constrained('ai_course_drafts');
            $table->unsignedInteger('revision');
            $table->foreignId('learning_course_id')->nullable()->constrained('learning_courses')->nullOnDelete();
            $table->string('title', 100);
            $table->string('tier', 10);
            $table->string('level', 20);
            $table->unsignedInteger('lesson_count');
            $table->json('snapshot');
            $table->foreignId('published_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('archived_at')->nullable();
            $table->foreignId('archived_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['draft_id', 'revision']);
        });

        Schema::create('ai_course_settings', function (Blueprint $table): void {
            $table->id();
            $table->unsignedSmallInteger('max_lessons')->default(20);
            $table->unsignedInteger('max_tokens')->default(24000);
            $table->unsignedTinyInteger('retries')->default(1);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
        DB::table('ai_course_settings')->insert(['id' => 1, 'max_lessons' => 20, 'max_tokens' => 24000, 'retries' => 1, 'created_at' => now(), 'updated_at' => now()]);

        Schema::create('learning_course_views', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_id')->constrained('learning_courses')->cascadeOnDelete();
            $table->timestamp('first_viewed_at');
            $table->unique(['user_id', 'course_id']);
            $table->index(['course_id', 'first_viewed_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('learning_course_views');
        Schema::dropIfExists('ai_course_settings');
        Schema::dropIfExists('ai_course_releases');
        Schema::dropIfExists('ai_course_jobs');
        Schema::dropIfExists('ai_course_lessons');
        Schema::dropIfExists('ai_course_drafts');
    }
};
