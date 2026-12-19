<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Reader engagement for Newsroom articles. Same columns as the Insights tables, so both use one service. */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['newsletter_reactions', 'newsletter_bookmarks'] as $name) {
            Schema::create($name, function (Blueprint $table) use ($name): void {
                $table->foreignId('article_id')->constrained('newsletter_issues')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                if ($name === 'newsletter_reactions') {
                    $table->string('type', 32);
                }
                $table->timestamps();
                $table->primary(['article_id', 'user_id']);
                $table->index('user_id');
            });
        }
        Schema::create('newsletter_comments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('article_id')->constrained('newsletter_issues')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('parent_id')->nullable()->constrained('newsletter_comments')->cascadeOnDelete();
            $table->text('body');
            $table->json('mentions')->nullable();
            $table->timestamp('hidden_at')->nullable();
            $table->uuid('request_key');
            $table->timestamps();
            $table->unique(['article_id', 'user_id', 'request_key']);
            $table->index(['article_id', 'parent_id', 'id']);
        });
        Schema::create('newsletter_comment_likes', function (Blueprint $table): void {
            $table->foreignId('comment_id')->constrained('newsletter_comments')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('type', 32)->default('like');
            $table->primary(['comment_id', 'user_id']);
        });
        Schema::create('newsletter_comment_reports', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('comment_id')->constrained('newsletter_comments')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('reason', 500);
            $table->string('status', 20)->default('pending');
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();
            $table->unique(['comment_id', 'user_id']);
            $table->index(['status', 'id']);
        });
    }

    public function down(): void
    {
        foreach (['newsletter_comment_reports', 'newsletter_comment_likes', 'newsletter_comments', 'newsletter_bookmarks', 'newsletter_reactions'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
