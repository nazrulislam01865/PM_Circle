<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('trend_comment_likes', function (Blueprint $table): void {
            $table->string('type', 32)->default('like');
        });
        Schema::table('trend_comments', function (Blueprint $table): void {
            $table->json('mentions')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('trend_comments', fn (Blueprint $table) => $table->dropColumn('mentions'));
        Schema::table('trend_comment_likes', fn (Blueprint $table) => $table->dropColumn('type'));
    }
};
