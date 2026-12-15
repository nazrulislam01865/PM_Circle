<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_editorial_drafts', function (Blueprint $table) {
            $table->string('trend_topic_key', 64)->nullable();
            $table->index(['feature', 'trend_topic_key', 'created_at'], 'editorial_trend_topic_rotation_idx');
        });
    }

    public function down(): void
    {
        Schema::table('ai_editorial_drafts', function (Blueprint $table) {
            $table->dropIndex('editorial_trend_topic_rotation_idx');
            $table->dropColumn('trend_topic_key');
        });
    }
};
