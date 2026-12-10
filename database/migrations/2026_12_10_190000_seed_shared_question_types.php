<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $legacy = DB::table('master_data_options')->where('category', 'pmp_question_type')->where('value', 'Single Select')->first();
        $labels = [
            'single_choice' => $legacy && $legacy->label !== 'Single Select' ? $legacy->label : 'Single choice',
            'multiple_choice' => 'Multiple choice', 'true_false' => 'True / False',
            'fill_blank' => 'Fill in the blank', 'numeric' => 'Numeric answer', 'open_ended' => 'Open-ended',
        ];
        $order = 0;
        foreach ($labels as $value => $label) {
            $order += 10;
            DB::table('master_data_options')->insertOrIgnore([
                'category' => 'question_type', 'value' => $value, 'label' => $label,
                'sort_order' => $value === 'single_choice' && $legacy ? $legacy->sort_order : $order,
                'is_active' => true, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
        // Preserve the old PMP row for rollback; it is no longer exposed or read by authoring.
    }

    public function down(): void
    {
        // Preserve administrator configuration and historical data on rollback.
    }
};
