<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_provider_calls', function (Blueprint $table): void {
            $table->id();
            // Operational correlation only; no FK or member identifiers in telemetry.
            $table->unsignedBigInteger('ai_request_id')->nullable()->index();
            $table->string('feature_code', 64);
            $table->string('operation', 24);
            $table->string('provider', 24);
            $table->string('model', 128)->nullable();
            $table->unsignedSmallInteger('http_status')->nullable();
            $table->unsignedInteger('latency_ms');
            $table->string('provider_request_id', 160)->nullable();
            $table->unsignedInteger('input_tokens')->nullable();
            $table->unsignedInteger('output_tokens')->nullable();
            $table->unsignedInteger('cached_tokens')->nullable();
            $table->timestamp('created_at')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_provider_calls');
    }
};
