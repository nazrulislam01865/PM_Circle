<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('newsletter_issues', function (Blueprint $table): void {
            // Null means no editorial classification; never guess the region of an old story.
            $table->string('editorial_type', 100)->nullable();
            $table->string('geography', 60)->nullable();
        });
        foreach (['News', 'Insights', 'Trends', 'Analysis', 'Research & Reports'] as $i => $type) {
            DB::table('master_data_options')->insertOrIgnore([
                'category' => 'newsletter_editorial_type', 'label' => $type, 'value' => $type,
                'sort_order' => ($i+1)*10, 'is_active' => true, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::table('newsletter_issues', fn (Blueprint $table) => $table->dropColumn(['editorial_type','geography']));
        // Keep the administrator's taxonomy edits on rollback; re-running up() is idempotent.
    }
};
