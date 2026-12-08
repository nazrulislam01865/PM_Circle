<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $groups = [
            'daily_challenge_frequency' => ['daily' => 'Every day', 'weekdays' => 'Monday–Friday', 'weekly' => 'Weekly'],
            'daily_challenge_weekday' => [1 => 'Monday', 2 => 'Tuesday', 3 => 'Wednesday', 4 => 'Thursday', 5 => 'Friday', 6 => 'Saturday', 7 => 'Sunday'],
        ];
        foreach ($groups as $category => $options) {
            $order = 0;
            foreach ($options as $value => $label) {
                DB::table('master_data_options')->insertOrIgnore([
                    'category' => $category, 'value' => (string) $value, 'label' => $label,
                    'sort_order' => ++$order * 10, 'is_active' => true, 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
        }
    }

    public function down(): void
    {
        // Keep administrator-managed master data and saved settings intact.
    }
};
