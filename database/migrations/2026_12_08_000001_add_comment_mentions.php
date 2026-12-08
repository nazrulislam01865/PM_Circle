<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        foreach (['comments', 'scenario_responses'] as $table) {
            Schema::table($table, fn (Blueprint $blueprint) => $blueprint->json('mentions')->nullable());
        }
    }

    public function down(): void
    {
        foreach (['comments', 'scenario_responses'] as $table) {
            Schema::table($table, fn (Blueprint $blueprint) => $blueprint->dropColumn('mentions'));
        }
    }
};
