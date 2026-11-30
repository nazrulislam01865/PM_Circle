<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('learning_course_recommendations', function (Blueprint $table): void {
            $table->foreignId('course_id')->constrained('learning_courses')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestamp('created_at');
            $table->primary(['course_id', 'user_id'], 'course_recommendations_identity');
            $table->index('user_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('learning_course_recommendations');
    }
};
