<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_features', function (Blueprint $table): void {
            $table->unsignedInteger('lesson_context_bytes')->nullable();
            $table->unsignedSmallInteger('lesson_history_messages')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('ai_features', fn (Blueprint $table) => $table->dropColumn(['lesson_context_bytes', 'lesson_history_messages']));
    }
};
