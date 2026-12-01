<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;

return new class extends Migration {
    public function up(): void
    {
        // The former approval flag did not distinguish pending from manually hidden reviews.
        // Existing course reviews are published as part of retiring mandatory approval.
        DB::table('learning_course_reviews')->where('is_published', false)->update(['is_published' => true]);
        Schema::table('learning_course_reviews', function (Blueprint $table): void {
            $table->boolean('is_published')->default(true)->change();
        });
    }

    public function down(): void
    {
        Schema::table('learning_course_reviews', function (Blueprint $table): void {
            $table->boolean('is_published')->default(false)->change();
        });
        // Do not hide previously visible reviews when rolling back the default.
    }
};
