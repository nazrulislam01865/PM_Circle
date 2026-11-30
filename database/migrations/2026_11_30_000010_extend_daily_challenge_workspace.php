<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('daily_challenge_settings', function (Blueprint $table): void {
            $table->string('generate_time', 5)->nullable(); // Preserve legacy schedule until explicitly saved.
            $table->string('frequency', 16)->default('daily');
            $table->json('workspace_rules')->nullable();
        });
    }
    public function down(): void
    {
        Schema::table('daily_challenge_settings', fn (Blueprint $table) => $table->dropColumn(['generate_time', 'frequency', 'workspace_rules']));
    }
};
