<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('ai_workspace_slots', fn (Blueprint $table) => $table->string('image_size', 20)->default('1536x1024'));
    }
    public function down(): void
    {
        Schema::table('ai_workspace_slots', fn (Blueprint $table) => $table->dropColumn('image_size'));
    }
};
