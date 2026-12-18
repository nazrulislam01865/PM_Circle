<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $types = [
            'News', 'Industry analysis', 'Career & employment trends', 'Research-based article',
            'Technology & AI updates', 'Career guidance', 'Skills & learning recommendations',
            'Professional success stories/case studies', 'Educational explainer', 'Attributed expert opinion',
        ];
        foreach ($types as $index => $type) {
            DB::table('master_data_options')->insertOrIgnore([
                'category' => 'insight_article_type', 'value' => $type, 'label' => $type,
                'sort_order' => ($index + 1) * 10, 'is_active' => true,
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }
        foreach (['News & trends', 'Career & learning'] as $index => $family) {
            DB::table('master_data_options')->insertOrIgnore([
                'category' => 'insight_family', 'value' => $family, 'label' => $family,
                'sort_order' => ($index + 1) * 10, 'is_active' => true,
                'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        // Keep administrator-managed choices intact.
    }
};
