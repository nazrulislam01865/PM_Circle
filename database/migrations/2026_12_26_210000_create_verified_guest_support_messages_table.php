<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('verified_guest_support_messages', function (Blueprint $table) {
            $table->id();
            $table->char('receipt', 64)->unique();
            $table->string('name', 120);
            $table->string('email', 254);
            $table->string('topic', 80);
            $table->string('subject', 180);
            $table->text('message');
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('verified_guest_support_messages');
    }
};
