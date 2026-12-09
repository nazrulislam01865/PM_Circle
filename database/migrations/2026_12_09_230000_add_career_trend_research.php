<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('trend_sources', function (Blueprint $table) {
            $table->unsignedBigInteger('verified_by')->nullable()->change();
            $table->timestamp('research_page_date')->nullable();
        });
        Schema::table('ai_editorial_drafts', function (Blueprint $table) {
            $table->text('trend_research_context')->nullable();
            $table->string('trend_research_error', 80)->nullable();
            $table->unsignedSmallInteger('trend_research_attempts')->default(0);
            $table->unsignedSmallInteger('trend_search_calls')->default(0);
            $table->timestamp('trend_research_due_at')->nullable();
            $table->json('trend_quality')->nullable();
        });
    }

    public function down(): void
    {
        // Do not destroy or misrepresent research evidence linked to published reports.
        if (DB::table('trend_sources')->whereNull('verified_by')->exists()) {
            throw new RuntimeException('Cannot roll back while automatically discovered evidence exists.');
        }
        Schema::table('ai_editorial_drafts', fn (Blueprint $table) => $table->dropColumn(['trend_research_context','trend_research_error','trend_research_attempts','trend_search_calls','trend_research_due_at','trend_quality']));
        Schema::table('trend_sources', function (Blueprint $table) {
            $table->dropColumn('research_page_date');
            $table->unsignedBigInteger('verified_by')->nullable(false)->change();
        });
    }
};
