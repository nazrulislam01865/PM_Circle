<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('comments', function (Blueprint $table): void {
            $table->boolean('thread_retained')->default(false);
        });
        Schema::table('scenario_responses', function (Blueprint $table): void {
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::table('scenario_responses', fn (Blueprint $table) => $table->dropSoftDeletes());
        Schema::table('comments', fn (Blueprint $table) => $table->dropColumn('thread_retained'));
    }
};
