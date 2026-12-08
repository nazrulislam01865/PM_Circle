<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Initial catalogue data from the Images API reference, 2026-12-08.
        // Administrators manage subsequent additions and prices in AI Workspace.
        $models = [
            'gpt-image-2.6-sunburst',
            'gpt-image-2.6-flare',
            'gpt-image-2.5-sunburst',
            'gpt-image-2.5-flare',
            'gpt-image-2.5-sunburst-2026-09-08',
            'gpt-image-2.5-flare-2026-09-08',
            'gpt-image-2',
            'gpt-image-2-2026-04-21',
            'gpt-image-1.5',
            'gpt-image-1-mini',
            'chatgpt-image-latest',
        ];
        $now = now();
        DB::table('ai_workspace_models')->insertOrIgnore(array_map(fn (string $code) => [
            'code' => $code,
            'name' => $code,
            'capability' => 'Image generation',
            'enabled' => true,
            'availability' => 'Active',
            'created_at' => $now,
            'updated_at' => $now,
        ], $models));
    }

    public function down(): void
    {
        // Preserve catalogue entries: they may already have approved prices,
        // administrator edits, historical usage, or active connection assignments.
    }
};
