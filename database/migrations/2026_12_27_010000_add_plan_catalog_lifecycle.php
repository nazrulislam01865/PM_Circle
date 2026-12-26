<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            $table->timestampTz('first_published_at')->nullable();
            $table->unsignedInteger('catalog_revision')->default(0);
        });
        Schema::create('plan_catalog_revisions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plan_id')->constrained()->restrictOnDelete();
            $table->unsignedInteger('revision');
            $table->string('action', 20);
            $table->unsignedBigInteger('actor_id')->nullable();
            $table->string('reason', 500);
            $table->json('snapshot');
            $table->timestampTz('created_at');
            $table->unique(['plan_id', 'revision']);
        });
        // All pre-existing codes are historical; preserve their precise acquisition and visibility state.
        $now = now();
        DB::table('plans')->update(['first_published_at' => $now]);
        DB::table('plans')->orderBy('id')->chunkById(100, function ($plans) use ($now) {
            $prices = DB::table('plan_prices')->whereIn('plan_id', $plans->pluck('id'))
                ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('plan_prices as newer')
                    ->whereColumn('newer.plan_id', 'plan_prices.plan_id')->whereColumn('newer.months', 'plan_prices.months')
                    ->whereColumn('newer.version', '>', 'plan_prices.version'))
                ->orderBy('months')->get(['plan_id', 'months', 'amount_minor', 'currency', 'active'])->groupBy('plan_id');
            foreach ($plans as $p) {
                DB::table('plan_catalog_revisions')->insert(['plan_id' => $p->id, 'revision' => 0, 'action' => 'baseline',
                    'actor_id' => null, 'reason' => 'Existing catalog at migration.', 'created_at' => $now,
                    'snapshot' => json_encode(['name' => $p->name, 'signup_badge' => $p->signup_badge,
                        'signup_visible' => (bool) $p->signup_visible, 'benefits' => json_decode($p->benefits ?? '[]', true),
                        'active' => (bool) $p->active, 'terms' => $prices->get($p->id, collect())->map(fn ($v) => [
                            'months' => (int) $v->months, 'amount_minor' => (int) $v->amount_minor, 'currency' => $v->currency, 'active' => (bool) $v->active,
                        ])->values()->all()], JSON_THROW_ON_ERROR)]);
            }
        });
    }

    public function down(): void
    {
        if (DB::table('plan_catalog_revisions')->where('revision', '>', 0)->exists()) {
            throw new RuntimeException('Catalog changes exist. Preserve the audit log and roll back application code, not this data migration.');
        }
        Schema::dropIfExists('plan_catalog_revisions');
        Schema::table('plans', fn (Blueprint $t) => $t->dropColumn(['catalog_revision', 'first_published_at']));
    }
};
