<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Inserting a missing catalog reference is sufficient. Authenticated
        // members without an active paid/granted term already resolve to Free.
        // Never rewrite member identities, staff roles, grants or subscriptions.
        DB::table('plans')->insertOrIgnore(['code' => 'free', 'name' => 'Free',
            'active' => true, 'signup_visible' => true, 'created_at' => now(), 'updated_at' => now()]);
        $planId = DB::table('plans')->where('code', 'free')->value('id');
        // A site may already have a later version, or an intentionally disabled
        // price. Leave it for the read-only preflight, do not resurrect v1.
        if (DB::table('plan_prices')->where('plan_id', $planId)->where('months', 1)->exists()) return;
        DB::table('plan_prices')->insertOrIgnore(['plan_id' => $planId, 'months' => 1, 'version' => 1,
            'amount_minor' => 0, 'currency' => 'BDT', 'active' => true, 'created_at' => now(), 'updated_at' => now()]);
    }

    public function down(): void
    {
        // Rows may have predated this migration or be referenced by later history.
        // A rollback must not delete or alter a genuine membership/price.
    }
};
