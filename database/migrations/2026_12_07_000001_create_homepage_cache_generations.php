<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    // Statement triggers in PostgreSQL cover bulk SQL, cascades and normal model writes.
    // Only changes relevant to serialized public cards advance generations. Engagement
    // and course statistics are intentionally TTL-bound, not a write hot spot.
    private const SOURCES = [
        'master_data_options' => ['configuration', ['category', 'value', 'label', 'is_active', 'sort_order']],
        'home_page_contents' => ['configuration', ['key', 'content', 'revision']],
        'learning_catalog_settings' => ['configuration', ['content']],
        'profile_reward_settings' => ['configuration', ['enabled', 'discount_type', 'discount_value', 'currency', 'validity_days']],
        'learning_courses' => ['courses', ['slug', 'title', 'summary', 'category', 'level', 'minutes', 'thumbnail', 'cover_path', 'access_tier', 'is_published', 'sort_order', 'deleted_at']],
        'posts' => ['posts', ['author_id', 'title', 'body', 'image_path', 'is_anonymous', 'topic', 'ai_generated', 'published_at', 'status', 'visibility', 'deleted_at']],
        'users' => ['identity', ['name', 'status', 'is_admin', 'email_verified_at', 'email']],
        'profiles' => ['identity', ['user_id', 'role', 'avatar_path', 'visibility', 'field_visibility']],
        'community_events' => ['events', ['slug', 'title', 'description', 'category', 'starts_at', 'format', 'location', 'host', 'open_to_everyone', 'sponsored', 'status']],
    ];

    public function up(): void
    {
        $driver = DB::connection()->getDriverName();
        if (! in_array($driver, ['pgsql', 'sqlite'], true)) {
            throw new RuntimeException('Homepage cache generations require PostgreSQL or SQLite.');
        }
        Schema::create('homepage_cache_generations', function (Blueprint $table): void {
            $table->string('scope', 32)->primary();
            $table->string('epoch', 36);
            $table->bigInteger('version')->default(0);
        });
        $epoch = (string) Str::uuid();
        foreach (['configuration', 'courses', 'posts', 'identity', 'events'] as $scope) {
            DB::table('homepage_cache_generations')->insert(['scope' => $scope, 'epoch' => $epoch, 'version' => 0]);
        }
        if ($driver === 'pgsql') {
            DB::unprepared(<<<'SQL'
                CREATE OR REPLACE FUNCTION pm_homepage_advance_generation() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    UPDATE homepage_cache_generations SET version = version + 1 WHERE scope = TG_ARGV[0];
                    RETURN NULL;
                END;
                $$;
                SQL);
        }
        foreach (self::SOURCES as $table => [$scope, $columns]) {
            $updates = implode(', ', array_map(fn ($column) => '"'.$column.'"', ['id', ...$columns]));
            if ($driver === 'pgsql') {
                DB::unprepared("CREATE TRIGGER pm_homepage_generation_{$table} AFTER INSERT OR DELETE OR TRUNCATE ON {$table} FOR EACH STATEMENT EXECUTE FUNCTION pm_homepage_advance_generation('{$scope}')");
                DB::unprepared("CREATE TRIGGER pm_homepage_generation_{$table}_update AFTER UPDATE OF {$updates} ON {$table} FOR EACH STATEMENT EXECUTE FUNCTION pm_homepage_advance_generation('{$scope}')");
            } else {
                foreach (['INSERT', 'DELETE', 'UPDATE OF '.$updates] as $i => $event) {
                    DB::unprepared("CREATE TRIGGER pm_homepage_generation_{$table}_{$i} AFTER {$event} ON {$table} BEGIN UPDATE homepage_cache_generations SET version = version + 1 WHERE scope = '{$scope}'; END");
                }
            }
        }
    }

    public function down(): void
    {
        foreach (self::SOURCES as $table => $_) {
            if (DB::connection()->getDriverName() === 'pgsql') {
                DB::unprepared("DROP TRIGGER IF EXISTS pm_homepage_generation_{$table} ON {$table}");
                DB::unprepared("DROP TRIGGER IF EXISTS pm_homepage_generation_{$table}_update ON {$table}");
            } else {
                foreach ([0, 1, 2] as $i) {
                    DB::unprepared("DROP TRIGGER IF EXISTS pm_homepage_generation_{$table}_{$i}");
                }
            }
        }
        if (DB::connection()->getDriverName() === 'pgsql') {
            DB::unprepared('DROP FUNCTION IF EXISTS pm_homepage_advance_generation()');
        }
        Schema::dropIfExists('homepage_cache_generations');
    }
};
