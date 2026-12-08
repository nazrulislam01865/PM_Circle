<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('ai_workspace_slots', fn (Blueprint $table) => $table->string('model', 80)->nullable());
        DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->whereNull('model')->update(['model' => config('pm-ai.daily_cover_model')]);
    }
    public function down(): void
    {
        Schema::table('ai_workspace_slots', fn (Blueprint $table) => $table->dropColumn('model'));
    }
};
