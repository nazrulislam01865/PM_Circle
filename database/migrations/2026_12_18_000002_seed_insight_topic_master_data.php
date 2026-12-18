<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $topics = [
            'Jobs & Employment', 'AI & Automation', 'Project & Program Management',
            'Product Management', 'Business Analysis', 'Software, IT & Technology',
            'Career & Professional Skills', 'Leadership & Management',
            'Business & Industry', 'Future of Work', 'Other Professions',
        ];
        foreach ($topics as $index => $topic) {
            DB::table('master_data_options')->insertOrIgnore([
                'category' => 'insight_topic', 'value' => $topic, 'label' => $topic,
                'sort_order' => ($index + 1) * 10, 'is_active' => true,
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        // Preserve administrator-managed options.
    }
};
