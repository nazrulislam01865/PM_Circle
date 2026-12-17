<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('resume_builder_templates', function (Blueprint $table): void {
            $table->string('source_path', 180)->nullable()->after('definition');
            $table->char('source_sha256', 64)->nullable()->after('source_path');
            $table->jsonb('analysis_report')->nullable()->after('source_sha256');
        });
    }

    public function down(): void
    {
        Schema::table('resume_builder_templates', function (Blueprint $table): void {
            $table->dropColumn(['source_path', 'source_sha256', 'analysis_report']);
        });
    }
};
