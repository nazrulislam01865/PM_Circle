<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('learning_courses', function (Blueprint $table): void {
            $table->string('category', 100)->nullable()->change();
        });
    }

    public function down(): void
    {
        if (DB::table('learning_courses')->whereNull('category')->exists()) {
            throw new RuntimeException('Assign categories to all retained courses before rolling back.');
        }
        Schema::table('learning_courses', function (Blueprint $table): void {
            $table->string('category', 100)->nullable(false)->change();
        });
    }
};
