<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['learning_course_reviews', 'learning_lesson_reviews'] as $table) {
            Schema::table($table, fn (Blueprint $schema) => $schema->json('comments')->nullable());
        }
    }

    public function down(): void
    {
        foreach (['learning_course_reviews', 'learning_lesson_reviews'] as $table) {
            Schema::table($table, fn (Blueprint $schema) => $schema->dropColumn('comments'));
        }
    }
};
