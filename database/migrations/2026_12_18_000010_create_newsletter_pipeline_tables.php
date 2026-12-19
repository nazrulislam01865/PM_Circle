<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('newsletter_settings', function (Blueprint $table): void {
            $table->unsignedTinyInteger('id')->primary();
            $table->text('settings');
            $table->unsignedInteger('version')->default(1);
            $table->boolean('automation_active')->default(false);
            $table->timestamp('automation_changed_at')->nullable();
            $table->string('paused_reason', 80)->nullable();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
        Schema::create('newsletter_feeds', function (Blueprint $table): void {
            $table->id();
            $table->string('label', 120);
            $table->string('url', 500);
            $table->char('url_hash', 64)->unique();
            $table->timestamp('last_checked_at')->nullable();
            $table->string('last_error', 160)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
        Schema::create('newsletter_sources', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('feed_id')->nullable()->constrained('newsletter_feeds')->nullOnDelete();
            $table->string('canonical_url', 500);
            $table->char('url_hash', 64)->unique();
            $table->string('domain', 190)->index();
            $table->string('title', 300);
            $table->text('snippet');
            $table->timestamp('published_at')->index();
            $table->timestamp('used_at')->nullable()->index();
            $table->string('rejected_reason', 60)->nullable();
            $table->timestamps();
        });
        Schema::create('newsletter_runs', function (Blueprint $table): void {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('kind', 20);
            $table->string('slot_key', 80)->nullable()->unique();
            $table->timestamp('slot_at')->nullable();
            $table->string('status', 20)->index();
            $table->string('outcome', 30)->nullable();
            $table->text('brief')->nullable();
            $table->text('stages')->nullable();
            $table->string('error_code', 80)->nullable();
            $table->unsignedInteger('scan_tokens')->default(0);
            $table->unsignedInteger('write_tokens')->default(0);
            $table->unsignedInteger('settings_version')->default(1);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();
            $table->index(['kind', 'status', 'id']);
        });
        Schema::create('newsletter_issues', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('run_id')->nullable()->constrained('newsletter_runs')->nullOnDelete();
            $table->string('mode', 10);
            $table->string('kind', 12);
            $table->string('status', 20)->index();
            $table->string('category', 120);
            $table->string('entity_slug', 160)->index();
            $table->string('title', 200);
            $table->string('slug', 190)->unique();
            $table->text('summary');
            $table->string('meta_description', 200);
            $table->text('takeaways');
            $table->text('body_markdown');
            $table->text('sources');
            $table->unsignedTinyInteger('confidence');
            $table->text('review_reasons')->nullable();
            $table->string('hero_alt', 200);
            $table->string('hero_style', 20);
            $table->string('cover_path', 160)->nullable();
            $table->string('cover_status', 12)->default('none');
            $table->string('cover_error', 80)->nullable();
            $table->unsignedBigInteger('cover_request_id')->nullable();
            $table->timestamp('cover_queued_at')->nullable();
            $table->timestamp('publication_at')->nullable()->index();
            $table->timestamp('published_at')->nullable()->index();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->string('reject_reason', 500)->nullable();
            $table->unsignedInteger('revision')->default(1);
            $table->timestamps();
        });
        Schema::create('newsletter_issue_versions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('issue_id')->constrained('newsletter_issues')->cascadeOnDelete();
            $table->unsignedInteger('revision');
            $table->text('payload');
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at');
            $table->unique(['issue_id', 'revision']);
        });
    }

    public function down(): void
    {
        foreach (['newsletter_issue_versions', 'newsletter_issues', 'newsletter_runs', 'newsletter_sources', 'newsletter_feeds', 'newsletter_settings'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
