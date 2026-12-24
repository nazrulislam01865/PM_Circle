<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        // SQLite's table rebuild when adding the Dec 14 foreign keys discarded
        // these original Dec 7 trigger definitions. PostgreSQL ALTER TABLE did not.
        // Recover the same trigger names and watched columns; IF NOT EXISTS keeps
        // the repair safe for databases whose existing triggers survived.
        if (DB::connection()->getDriverName() !== 'sqlite') return;
        $sources = [
            'learning_courses' => ['courses', ['slug', 'title', 'summary', 'category', 'level', 'minutes', 'thumbnail', 'cover_path', 'access_tier', 'is_published', 'sort_order', 'deleted_at']],
            'users' => ['identity', ['name', 'status', 'is_admin', 'email_verified_at', 'email']],
        ];
        foreach ($sources as $table => [$scope, $columns]) {
            $updates = implode(', ', array_map(fn ($column) => '"'.$column.'"', ['id', ...$columns]));
            foreach (['INSERT', 'DELETE', 'UPDATE OF '.$updates] as $i => $event) {
                DB::unprepared("CREATE TRIGGER IF NOT EXISTS pm_homepage_generation_{$table}_{$i} AFTER {$event} ON {$table} FOR EACH ROW BEGIN UPDATE homepage_cache_generations SET version = version + 1 WHERE scope = '{$scope}'; END");
            }
        }
    }

    public function down(): void
    {
        // Restored triggers belong to the original cache-generation migration.
        // Never drop them on rollback; that would reintroduce stale content.
    }
};
