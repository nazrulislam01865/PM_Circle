<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('learning_courses', function (Blueprint $table): void {
            $table->string('access_tier', 12)->nullable()->default('free')->change();
            $table->softDeletes();
        });
    }
    public function down(): void
    {
        // Do not expose previously deleted or unassigned courses on rollback.
        if (\Illuminate\Support\Facades\DB::table('learning_courses')->whereNull('access_tier')->orWhereNotNull('deleted_at')->exists()) {
            throw new \RuntimeException('Resolve unassigned and deleted courses before rolling back.');
        }
        Schema::table('learning_courses', function (Blueprint $table): void {
            $table->string('access_tier', 12)->nullable(false)->default('free')->change();
            $table->dropSoftDeletes();
        });
    }
};
