<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('trend_sources', function (Blueprint $table): void {
            $table->string('feed_key', 64)->nullable();
            $table->index(['feed_key', 'published_at'], 'trend_sources_feed_date_idx');
        });
    }

    public function down(): void
    {
        Schema::table('trend_sources', function (Blueprint $table): void {
            $table->dropIndex('trend_sources_feed_date_idx');
            $table->dropColumn('feed_key');
        });
    }
};
