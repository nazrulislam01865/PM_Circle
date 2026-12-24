<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('editorial_cover_fingerprints', function (Blueprint $table) {
            $table->string('sha256', 64)->primary();
            // Intentionally not a foreign key: retention of an AI usage
            // record or first cover must not affect future duplicate checks.
            $table->unsignedBigInteger('first_request_id');
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('editorial_cover_fingerprints');
    }
};
