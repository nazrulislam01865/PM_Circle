<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        // Keep the date lookup indexed; uniqueness is now per editorial draft, not per day.
        if (Schema::hasIndex('scenarios', 'scenarios_daily_slot_unique')) {
            Schema::table('scenarios', fn (Blueprint $table) => $table->dropUnique('scenarios_daily_slot_unique'));
        }
        // Some installations received the earlier replacement-only migration.
        DB::statement('DROP INDEX IF EXISTS scenarios_daily_slot_active_unique');
        if (! Schema::hasIndex('scenarios', 'scenarios_daily_slot_history_index')) {
            Schema::table('scenarios', fn (Blueprint $table) => $table->index('daily_slot', 'scenarios_daily_slot_history_index'));
        }
    }

    public function down(): void
    {
        if (DB::table('scenarios')->whereNotNull('daily_slot')->groupBy('daily_slot')->havingRaw('COUNT(*) > 1')->exists()) {
            throw new RuntimeException('Cannot restore one challenge per date without resolving existing publication history.');
        }
        Schema::table('scenarios', fn (Blueprint $table) => $table->unique('daily_slot'));
        // Keep the history index: it may have been created by an earlier migration.
    }
};
