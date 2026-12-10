<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::table('master_data_options')->insertOrIgnore([
            'category' => 'pmp_question_type', 'value' => 'Single Select', 'label' => 'Single Select',
            'sort_order' => 10, 'is_active' => true, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        // Preserve administrator configuration on rollback, as with course master data.
    }
};
