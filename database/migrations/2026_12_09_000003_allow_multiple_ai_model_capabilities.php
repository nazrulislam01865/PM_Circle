<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_workspace_models', function (Blueprint $table): void {
            $table->unique(['code', 'capability'], 'ai_workspace_models_code_capability_unique');
            $table->dropUnique('ai_workspace_models_code_unique');
        });
    }

    public function down(): void
    {
        if (DB::table('ai_workspace_models')->select('code')->groupBy('code')->havingRaw('COUNT(*) > 1')->exists()) {
            throw new RuntimeException('Resolve multi-capability model entries before rolling back. No registry rows were removed.');
        }
        Schema::table('ai_workspace_models', function (Blueprint $table): void {
            $table->unique('code');
            $table->dropUnique('ai_workspace_models_code_capability_unique');
        });
    }
};
