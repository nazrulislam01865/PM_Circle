<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('membership_module_access', function (Blueprint $table): void {
            $table->unsignedSmallInteger('id')->primary();
            $table->unsignedBigInteger('revision')->default(0);
            $table->jsonb('published')->nullable();
            $table->jsonb('draft')->nullable();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
        DB::table('membership_module_access')->insert(['id' => 1, 'created_at' => now(), 'updated_at' => now()]);
    }
    public function down(): void
    {
        Schema::dropIfExists('membership_module_access');
    }
};
