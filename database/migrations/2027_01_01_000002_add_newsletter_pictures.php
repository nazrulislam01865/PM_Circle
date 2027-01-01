<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Pictures inside News & Insights articles. One row is one made version; the article text names the version it shows. */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('newsletter_pictures')) {
            return;
        }
        Schema::create('newsletter_pictures', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('issue_id')->index();
            // Versions of the same picture share a slot.
            $table->uuid('slot')->index();
            $table->string('status', 20);
            $table->string('description', 400);
            // Set when AI changes an earlier version instead of drawing a new picture.
            $table->unsignedBigInteger('source_id')->nullable();
            $table->string('change_request', 500)->nullable();
            $table->string('path', 120)->nullable();
            // The image this picture was matched to, so the editor can see when the cover changed afterwards.
            $table->string('style_key', 120)->nullable();
            $table->string('error_code', 64)->nullable();
            $table->unsignedBigInteger('request_id')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('newsletter_pictures');
    }
};
