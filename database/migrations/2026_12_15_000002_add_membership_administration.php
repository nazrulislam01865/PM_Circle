<?php

use App\Domain\Billing\Queries\ModuleAccessHistory;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('membership_module_access', function (Blueprint $table): void {
            $table->jsonb('operational_settings')->nullable();
            $table->unsignedBigInteger('settings_revision')->default(0);
        });
        Schema::create('membership_access_revisions', function (Blueprint $table): void {
            $table->unsignedBigInteger('revision')->primary();
            $table->jsonb('snapshot');
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('source', 16);
            $table->timestampTz('created_at');
        });
        $row = DB::table('membership_module_access')->where('id', 1)->first(['published', 'revision']);
        if ($row?->published !== null) {
            // Capture observed current state; do not claim to know the original author or time.
            ModuleAccessHistory::record((int) $row->revision, json_decode($row->published, true, 512, JSON_THROW_ON_ERROR), null, 'baseline');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('membership_access_revisions');
        Schema::table('membership_module_access', fn (Blueprint $table) => $table->dropColumn(['operational_settings', 'settings_revision']));
    }
};
