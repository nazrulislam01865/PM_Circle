<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('scenario_responses', function (Blueprint $table) {
            // Null means a pre-growth public discussion. Preserve those records unchanged.
            $table->string('visibility', 12)->nullable();
            $table->index(['scenario_id', 'parent_id', 'visibility'], 'challenge_wall_visibility_idx');
        });
        Schema::create('scenario_response_drafts', function (Blueprint $table) {
            $table->foreignId('scenario_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->text('body');
            $table->string('visibility', 12)->default('private');
            $table->timestamps();
            $table->primary(['scenario_id', 'user_id']);
        });
    }

    public function down(): void
    {
        // Dropping privacy metadata would silently publish previously private responses.
        if (DB::table('scenario_responses')->whereIn('visibility', ['private', 'anonymous'])->exists()
            || DB::table('scenario_response_drafts')->exists()) {
            throw new RuntimeException('Resolve protected challenge responses and drafts before removing privacy support.');
        }
        Schema::dropIfExists('scenario_response_drafts');
        Schema::table('scenario_responses', function (Blueprint $table) {
            $table->dropIndex('challenge_wall_visibility_idx');
            $table->dropColumn('visibility');
        });
    }
};
