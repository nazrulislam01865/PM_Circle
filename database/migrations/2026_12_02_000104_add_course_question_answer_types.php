<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('learning_course_questions', function (Blueprint $table): void {
            $table->string('question_type', 24)->default('single_choice');
            $table->text('correct_option')->change();
        });
        Schema::table('learning_lesson_checks', function (Blueprint $table): void {
            $table->text('option')->change();
        });
    }

    public function down(): void
    {
        // Narrowing answer columns would destroy learner answers and answer keys.
        throw new LogicException('Restore a pre-migration backup to roll back answer-type support safely.');
    }
};
