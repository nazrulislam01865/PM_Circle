<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('posts', fn (Blueprint $table) => $table->boolean('comments_closed')->default(false));
        Schema::table('comments', function (Blueprint $table) {
            $table->boolean('is_anonymous')->default(false);
            $table->boolean('is_highlighted')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('comments', fn (Blueprint $table) => $table->dropColumn(['is_anonymous', 'is_highlighted']));
        Schema::table('posts', fn (Blueprint $table) => $table->dropColumn('comments_closed'));
    }
};
