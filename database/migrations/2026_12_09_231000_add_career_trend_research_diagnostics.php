<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('ai_editorial_drafts', fn (Blueprint $table) => $table->json('trend_research_diagnostics')->nullable());
    }

    public function down(): void
    {
        Schema::table('ai_editorial_drafts', fn (Blueprint $table) => $table->dropColumn('trend_research_diagnostics'));
    }
};
