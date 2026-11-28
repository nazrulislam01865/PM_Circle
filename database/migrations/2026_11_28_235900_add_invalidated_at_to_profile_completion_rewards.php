<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('profile_completion_rewards', function (Blueprint $table): void {
            $table->timestampTz('invalidated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('profile_completion_rewards', function (Blueprint $table): void {
            $table->dropColumn('invalidated_at');
        });
    }
};
