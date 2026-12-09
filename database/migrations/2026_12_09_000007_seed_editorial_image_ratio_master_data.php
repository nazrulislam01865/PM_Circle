<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $now = now();
        $rows = [];
        foreach ([
            '1536x1024' => 'Landscape · 3:2',
            '1024x1024' => 'Square · 1:1',
            '1024x1536' => 'Portrait · 2:3',
        ] as $value => $label) {
            $rows[] = ['category' => 'editorial_image_ratio', 'value' => $value, 'label' => $label,
                'sort_order' => (count($rows) + 1) * 10, 'is_active' => true, 'created_at' => $now, 'updated_at' => $now];
        }
        DB::table('master_data_options')->insertOrIgnore($rows);
    }

    public function down(): void
    {
        // Preserve administrator-managed presets and saved image connections.
    }
};
