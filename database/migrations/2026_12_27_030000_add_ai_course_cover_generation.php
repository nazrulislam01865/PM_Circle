<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_course_settings', function (Blueprint $table): void {
            $table->boolean('cover_enabled')->default(false);
            $table->string('cover_model', 160)->nullable();
            // Store only the reference, never the API key. A deleted credential must fail closed.
            $table->foreignId('cover_credential_id')->nullable()->constrained('ai_workspace_credentials')->nullOnDelete();
            $table->string('cover_size', 20)->nullable();
            $table->text('cover_guidance')->nullable();
        });
        Schema::table('ai_course_drafts', function (Blueprint $table): void {
            $table->boolean('cover_required')->default(false);
            $table->string('cover_status', 16)->default('missing');
            $table->string('cover_image_path')->nullable();
            $table->string('cover_error_code', 80)->nullable();
            $table->unsignedBigInteger('cover_request_id')->nullable();
            $table->uuid('cover_attempt')->nullable();
            $table->char('cover_source_hash', 64)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('ai_course_drafts', function (Blueprint $table): void {
            $table->dropColumn(['cover_required', 'cover_status', 'cover_image_path', 'cover_error_code', 'cover_request_id', 'cover_attempt', 'cover_source_hash']);
        });
        Schema::table('ai_course_settings', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('cover_credential_id');
            $table->dropColumn(['cover_enabled', 'cover_model', 'cover_size', 'cover_guidance']);
        });
    }
};
