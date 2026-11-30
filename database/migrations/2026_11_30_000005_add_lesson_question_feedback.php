<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('learning_course_questions', function (Blueprint $table): void {
            $table->text('incorrect_feedback')->nullable();
            $table->unsignedSmallInteger('revisit_section_order')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('learning_course_questions', fn (Blueprint $table) => $table->dropColumn(['incorrect_feedback', 'revisit_section_order']));
    }
};
