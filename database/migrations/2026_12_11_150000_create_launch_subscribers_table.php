<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('launch_subscribers', function (Blueprint $table): void {
            $table->id();
            $table->string('full_name', 120);
            $table->string('profession', 120);
            $table->string('email', 254)->unique();
            $table->timestamp('notified_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('launch_subscribers');
    }
};
