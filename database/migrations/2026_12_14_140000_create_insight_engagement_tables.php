<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        foreach (['trend_reactions', 'trend_bookmarks'] as $name) {
            Schema::create($name, function (Blueprint $table) use ($name): void {
                $table->foreignId('article_id')->constrained('trend_articles')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                if ($name === 'trend_reactions') $table->string('type', 32);
                $table->timestamps();
                $table->primary(['article_id', 'user_id']);
                $table->index('user_id');
            });
        }
        Schema::create('trend_comments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('article_id')->constrained('trend_articles')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('parent_id')->nullable()->constrained('trend_comments')->cascadeOnDelete();
            $table->text('body');
            $table->timestamp('hidden_at')->nullable();
            $table->uuid('request_key');
            $table->timestamps();
            $table->unique(['article_id','user_id', 'request_key']);
            $table->index(['article_id', 'parent_id', 'id']);
        });
        Schema::create('trend_comment_likes', function (Blueprint $table): void {
            $table->foreignId('comment_id')->constrained('trend_comments')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->primary(['comment_id','user_id']);
        });
        Schema::create('trend_comment_reports', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('comment_id')->constrained('trend_comments')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('reason', 500);
            $table->string('status', 20)->default('pending');
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->index(['status','id']);
            $table->timestamps();
            $table->unique(['comment_id','user_id']);
        });
        Schema::create('trend_subscribers', function (Blueprint $table): void {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->timestamps();
        });
        Schema::create('trend_digest_deliveries', function (Blueprint $table): void {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('week');
            $table->string('status', 20);
            $table->timestamps();
            $table->primary(['user_id','week']);
        });
    }
    public function down(): void
    {
        foreach (['trend_digest_deliveries','trend_subscribers','trend_comment_reports','trend_comment_likes','trend_comments','trend_bookmarks','trend_reactions'] as $table) Schema::dropIfExists($table);
    }
};
