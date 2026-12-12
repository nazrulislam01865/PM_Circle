<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('ai_workspace_models', function (Blueprint $table): void {
            $table->string('provider_adapter', 24)->nullable()->index();
        });
        // No existing selection, key or price is changed. Legacy entries resolve through their native transport.
        foreach (config('pm-ai-providers.compatible', []) as $code => $definition) {
            $slot = \App\Domain\AI\Services\AiProviderRegistry::slot($code);
            if (! $slot) continue;
            DB::table('ai_workspace_slots')->insertOrIgnore(['slot' => $slot]);
            if (! DB::table('ai_workspace_providers')->where('adapter', $code)->exists()) {
                DB::table('ai_workspace_providers')->insertOrIgnore(['name'=>$definition['label'], 'adapter'=>$code, 'status'=>'Standby', 'is_default'=>false, 'created_at'=>now(), 'updated_at'=>now()]);
            }
        }
    }

    public function down(): void
    {
        // A rollback may not silently reinterpret a registered model or remove a configured provider.
        if (DB::table('ai_workspace_models')->whereNotNull('provider_adapter')->exists()) throw new RuntimeException('Reassign/remove explicit model associations before rolling back the dynamic provider registry.');
        Schema::table('ai_workspace_models', fn (Blueprint $table) => $table->dropColumn('provider_adapter'));
    }
};
