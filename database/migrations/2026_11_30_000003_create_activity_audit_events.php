<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('member_activity_visibility', function (Blueprint $table): void {
            $table->json('boundary_ids')->nullable();
        });

        Schema::create('activity_audit_events', function (Blueprint $table): void {
            $table->id();
            // Retain identifiers even if an account is subsequently removed.
            $table->unsignedBigInteger('actor_id');
            $table->unsignedBigInteger('member_id');
            $table->string('event', 32);
            $table->unsignedBigInteger('subject_id')->nullable();
            $table->uuid('request_id')->nullable();
            $table->timestamp('occurred_at');
            $table->unique(['actor_id', 'request_id']);
            $table->index(['member_id', 'occurred_at', 'id']);
            $table->index(['member_id', 'event', 'id']);
            $table->index(['occurred_at', 'id']);
        });

        // Existing installations retained the most recent clear checkpoint only.
        DB::table('activity_audit_events')->insertUsing(
            ['actor_id', 'member_id', 'event', 'occurred_at'],
            DB::table('member_activity_visibility')->selectRaw("user_id, user_id, 'history_cleared', hidden_before")
        );
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_audit_events');
        Schema::table('member_activity_visibility', function (Blueprint $table): void {
            $table->dropColumn('boundary_ids');
        });
    }
};
