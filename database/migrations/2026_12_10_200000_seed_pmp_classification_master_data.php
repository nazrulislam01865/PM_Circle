<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $groups = [
            'pmp_exam_domain' => ['People', 'Process', 'Business Environment'],
            'pmp_question_difficulty' => ['Easy', 'Moderate', 'Hard'],
            'pmp_question_approach' => ['Predictive', 'Adaptive / Agile', 'Hybrid'],
            'pmp_review_status' => ['Editorial draft', 'In review', 'Needs revision', 'Approved', 'Rejected'],
            'pmp_bank_status' => ['active', 'inactive'],
        ];
        $rows = [];
        foreach ($groups as $category => $values) {
            foreach ($values as $index => $value) {
                $rows[] = ['category' => $category, 'value' => $value,
                    'label' => $category === 'pmp_bank_status' ? ucfirst($value) : $value,
                    'sort_order' => ($index + 1) * 10, 'is_active' => true,
                    'created_at' => now(), 'updated_at' => now()];
            }
        }
        DB::table('master_data_options')->insertOrIgnore($rows);
    }

    public function down(): void
    {
        // Preserve administrator configuration and historical question data.
    }
};
