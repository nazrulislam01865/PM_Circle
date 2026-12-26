<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Historical undated legacy rows are deliberately retained. SQLite relies on the validated write boundary. */
return new class extends Migration {
    private function termCheck(string $identity): string
    {
        return "CHECK ((months IS NULL AND starts_at IS NULL AND ends_at IS NULL) OR (($identity) AND months IS NOT NULL AND starts_at IS NOT NULL AND ends_at IS NOT NULL AND months BETWEEN 1 AND 60 AND ends_at > starts_at))";
    }

    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') return;
        DB::statement("ALTER TABLE temporary_memberships DROP CONSTRAINT temporary_memberships_valid_term, ADD CONSTRAINT temporary_memberships_valid_term ".$this->termCheck("plan_code <> 'free'"));
        DB::statement('ALTER TABLE temporary_memberships ADD CONSTRAINT temporary_memberships_plan_identity FOREIGN KEY (plan_code) REFERENCES plans(code) NOT VALID');
        // Do not rewrite an old orphan to manufacture entitlements. New writes are constrained either way.
        if (! DB::table('temporary_memberships as t')->whereNotExists(fn ($q) => $q->selectRaw('1')->from('plans as p')->whereColumn('p.code', 't.plan_code'))->exists()) {
            DB::statement('ALTER TABLE temporary_memberships VALIDATE CONSTRAINT temporary_memberships_plan_identity');
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'pgsql') return;
        if (DB::table('temporary_memberships')->whereNotNull('months')->whereNotIn('plan_code', ['plus', 'pro'])->exists()) {
            throw new RuntimeException('Cannot restore the old three-tier constraint while custom dated grants exist. Restore a reviewed backup instead.');
        }
        DB::statement("ALTER TABLE temporary_memberships DROP CONSTRAINT temporary_memberships_plan_identity, DROP CONSTRAINT temporary_memberships_valid_term, ADD CONSTRAINT temporary_memberships_valid_term ".$this->termCheck("plan_code IN ('plus','pro')"));
    }
};
