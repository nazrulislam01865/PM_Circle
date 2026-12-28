<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** An archived course leaves the catalogue and takes no new learners; enrolled learners keep it. */
return new class extends Migration
{
    public function up(): void
    {
        // Some databases already have the column; adding it again would stop every later migration.
        if (Schema::hasColumn('learning_courses', 'archived_at')) {
            return;
        }

        Schema::table('learning_courses', fn (Blueprint $table) => $table->timestamp('archived_at')->nullable());
    }

    public function down(): void
    {
        Schema::table('learning_courses', fn (Blueprint $table) => $table->dropColumn('archived_at'));
    }
};
