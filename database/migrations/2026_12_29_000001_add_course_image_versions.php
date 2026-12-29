<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Keeps every generated course cover, and groups the versions of each lesson picture, so a person can go back to an earlier one. */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('ai_course_cover_images')) {
            Schema::create('ai_course_cover_images', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('draft_id')->index();
                $table->uuid('attempt')->unique();
                // The cover this one was edited from; empty for a cover made from the description.
                $table->uuid('source_attempt')->nullable();
                $table->text('prompt')->nullable();
                $table->string('change_request', 500)->nullable();
                $table->unsignedBigInteger('request_id')->nullable();
                $table->timestamp('ready_at')->nullable();
                $table->timestamp('approved_at')->nullable();
                $table->unsignedBigInteger('approved_by')->nullable();
                $table->timestamps();
            });
        }
        if (! Schema::hasColumn('ai_course_lesson_pictures', 'slot')) {
            Schema::table('ai_course_lesson_pictures', function (Blueprint $table): void {
                $table->uuid('slot')->nullable()->index();
                $table->string('change_request', 500)->nullable();
                // The picture whose look this one follows, normally the course cover.
                $table->string('style_key', 80)->nullable();
            });
        }
        DB::table('ai_course_drafts')->whereNotNull('cover_image_path')->orderBy('id')->each(function (object $draft): void {
            $attempt = pathinfo((string) $draft->cover_image_path, PATHINFO_FILENAME);
            if (preg_match('/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/D', $attempt) !== 1) return;
            DB::table('ai_course_cover_images')->insertOrIgnore(['draft_id' => $draft->id, 'attempt' => $attempt, 'request_id' => $draft->cover_request_id,
                'prompt' => json_decode((string) $draft->brief, true)['cover_prompt'] ?? null, 'ready_at' => $draft->updated_at, 'created_at' => $draft->updated_at, 'updated_at' => $draft->updated_at]);
        });
        // A replacement names the picture it replaced, so older rows can be joined into one history.
        $slots = [];
        DB::table('ai_course_lesson_pictures')->whereNull('slot')->orderBy('id')->each(function (object $row) use (&$slots): void {
            $slot = $slots[$row->lesson_id.'|'.$row->target] ??= $row->attempt;
            if ($row->filename !== null) $slots[$row->lesson_id.'|'.$row->filename] = $slot;
            DB::table('ai_course_lesson_pictures')->where('id', $row->id)->update(['slot' => $slot]);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_course_cover_images');
        if (Schema::hasColumn('ai_course_lesson_pictures', 'slot')) {
            Schema::table('ai_course_lesson_pictures', function (Blueprint $table): void {
                $table->dropIndex(['slot']);
                $table->dropColumn(['slot', 'change_request', 'style_key']);
            });
        }
    }
};
