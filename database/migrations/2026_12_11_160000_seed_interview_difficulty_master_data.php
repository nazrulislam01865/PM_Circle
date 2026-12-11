<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $rows = [];
        // Preserve the original authoring values and any already stored classifications.
        $values = array_values(array_unique(array_merge(['Easy', 'Medium', 'Hard'],
            DB::table('interview_questions')->whereNotNull('difficulty')->distinct()->pluck('difficulty')->filter()->all())));
        foreach ($values as $index => $value) {
            $rows[] = ['category' => 'interview_difficulty', 'value' => $value, 'label' => $value,
                'sort_order' => ($index + 1) * 10, 'is_active' => true,
                'created_at' => now(), 'updated_at' => now()];
        }
        DB::table('master_data_options')->insertOrIgnore($rows);
    }

    public function down(): void
    {
        // Retain configured choices and their references in existing questions.
    }
};
