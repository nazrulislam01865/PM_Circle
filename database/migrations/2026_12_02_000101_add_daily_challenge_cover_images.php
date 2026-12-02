<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('ai_editorial_drafts', function (Blueprint $table): void {
            $table->string('cover_image_path')->nullable();
            $table->string('cover_status', 24)->nullable();
            $table->string('cover_error_code', 80)->nullable();
            $table->unsignedBigInteger('cover_request_id')->nullable();
        });
        Schema::table('scenarios', function (Blueprint $table): void {
            $table->string('cover_image_path')->nullable();
        });
    }
    public function down(): void
    {
        Schema::table('ai_editorial_drafts', fn (Blueprint $table) => $table->dropColumn(['cover_image_path', 'cover_status', 'cover_error_code', 'cover_request_id']));
        Schema::table('scenarios', fn (Blueprint $table) => $table->dropColumn('cover_image_path'));
    }
};
