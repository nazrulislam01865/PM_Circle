<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_requests', function (Blueprint $table): void {
            // A delivery retry is not the same as an accepted provider execution attempt.
            $table->unsignedTinyInteger('execution_attempts')->default(0);
            $table->timestamp('retry_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('ai_requests', function (Blueprint $table): void {
            $table->dropColumn(['execution_attempts', 'retry_at']);
        });
    }
};
