<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** AI course brief and lesson plan text has no fixed length: authors may paste 10,000+ characters. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_course_drafts', function (Blueprint $table): void {
            foreach (['title', 'topic', 'audience', 'blurb'] as $column) {
                $table->text($column)->default('')->change();
            }
        });
        Schema::table('ai_course_lessons', function (Blueprint $table): void {
            $table->text('title')->change();
            $table->text('module')->change();
            $table->text('outcome')->default('')->change();
        });
    }

    public function down(): void
    {
        // Narrowing again would cut or reject longer text that authors have saved, so the columns stay as text.
    }
};
