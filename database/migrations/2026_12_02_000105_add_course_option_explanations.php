<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('learning_course_questions', function (Blueprint $table): void {
            $table->json('option_explanations')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('learning_course_questions', function (Blueprint $table): void {
            $table->dropColumn('option_explanations');
        });
    }
};
