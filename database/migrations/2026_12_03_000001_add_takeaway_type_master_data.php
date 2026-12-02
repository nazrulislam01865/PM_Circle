<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $now = now();
        $rows = [];
        foreach (['idea' => 'Idea', 'definition' => 'Definition', 'example' => 'Example', 'practical_implication' => 'Practical implementation'] as $value => $label) {
            $rows[] = ['category' => 'course_takeaway_type', 'value' => $value, 'label' => $label,
                'sort_order' => (count($rows) + 1) * 10, 'is_active' => true, 'created_at' => $now, 'updated_at' => $now];
        }
        DB::table('master_data_options')->insertOrIgnore($rows);
    }

    public function down(): void
    {
        // Preserve administrator-edited master data and existing content.
    }
};
