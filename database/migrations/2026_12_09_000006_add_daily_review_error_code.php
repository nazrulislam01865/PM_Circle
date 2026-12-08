<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('scenario_responses', fn (Blueprint $table) => $table->string('ai_review_error_code', 80)->nullable());
    }

    public function down(): void
    {
        Schema::table('scenario_responses', fn (Blueprint $table) => $table->dropColumn('ai_review_error_code'));
    }
};
