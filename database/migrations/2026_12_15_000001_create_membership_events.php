<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('temporary_memberships', function (Blueprint $table): void {
            $table->unsignedBigInteger('revision')->default(0);
        });
        Schema::create('membership_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('event_key', 120)->unique();
            $table->string('source', 24);
            $table->string('action', 24);
            $table->json('before')->nullable();
            $table->json('after')->nullable();
            $table->string('reason', 500);
            $table->timestamp('created_at')->useCurrent();
            $table->index(['user_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('membership_events');
        Schema::table('temporary_memberships', fn (Blueprint $table) => $table->dropColumn('revision'));
    }
};
