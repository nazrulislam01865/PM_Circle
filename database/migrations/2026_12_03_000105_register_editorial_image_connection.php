<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        DB::table('ai_workspace_slots')->insertOrIgnore(['slot' => 'editorial_image_api_key']);
    }

    public function down(): void
    {
        // Never remove an assigned credential or its accounting history.
        DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->whereNull('credential_id')->delete();
    }
};
