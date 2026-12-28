<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // One row per member per comment, for comment types without their own reaction table.
        Schema::create('content_reactions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('target', 24);
            $table->unsignedBigInteger('target_id');
            $table->string('type', 32);
            $table->timestamps();
            $table->unique(['target', 'target_id', 'user_id'], 'content_reactions_identity');
        });
        Schema::create('course_review_replies', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('review_id')->constrained('learning_course_reviews')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->text('body');
            $table->timestamps();
            $table->index(['review_id', 'id'], 'course_review_replies_thread');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('course_review_replies');
        Schema::dropIfExists('content_reactions');
    }
};
