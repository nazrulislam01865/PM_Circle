<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Lets the lesson prompt use tables, charts, steps, statistics, links and picture suggestions, and records each generated picture. */
return new class extends Migration
{
    private const OLD = 'Never use HTML, tables, links or images.';

    private const NEW = <<<'TEXT'
Never use HTML.
Figures, only inside the text of blocks. Real courses mix text with visuals, so use a figure when it explains something faster than sentences would, and use none when plain text is enough. Never add one as decoration and never repeat in text what the figure already shows. At most two figures in a block and four in the lesson. Put a sentence before each figure that says what to look at, leave a blank line around it, and write each one in exactly this form:
- Table, to compare two or more things on the same points, or to show a filled-in template: Markdown rows such as "| Risk | Impact | Response |", then "| --- | --- | --- |", then one row per line. Two to four columns, at most eight rows, short cells.
- Bar chart, to compare two to eight amounts: one line "CHART: title | label: number | label: number". Give every number the same unit, for example "CHART: Example: hours per task | Design: 12 h | Build: 30 h". When the numbers come from your fictional example, start the title with "Example:".
- Process, for three to six named stages that follow each other: one line "FLOW: title | stage | stage | stage". Use numbered lines instead when each step needs a sentence.
- Statistic: one line "STAT: number | what it means | source title". Only for a figure that is written in the reference_notes or the course brief. Never state one from memory.
- Picture suggestion, only when a scene, object or layout is easier to see than to describe: one line "PICTURE: what the picture shows". At most one in the lesson. Describe a concrete scene without any words, labels, logos or real people in it.
- Link: [source title](web address), only with a web address that is written in reference_notes, at the sentence it supports. Never write any other web address.
TEXT;

    public function up(): void
    {
        if (! Schema::hasTable('ai_course_lesson_pictures')) {
            Schema::create('ai_course_lesson_pictures', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('draft_id')->index();
                $table->unsignedBigInteger('lesson_id')->index();
                $table->uuid('attempt')->unique();
                // The suggestion or the saved picture this request replaces in the lesson text.
                $table->string('target', 400);
                $table->string('description', 400);
                $table->string('status', 20);
                $table->string('error_code', 64)->nullable();
                $table->unsignedBigInteger('request_id')->nullable();
                $table->string('filename', 60)->nullable();
                $table->timestamps();
            });
        }
        DB::transaction(function (): void {
            $feature = DB::table('ai_features')->where('code', 'course_lesson_draft')->lockForUpdate()->first();
            if (! $feature) return;
            $current = DB::table('ai_prompt_versions')->where('feature_code', 'course_lesson_draft')->where('version', $feature->prompt_version)->first();
            // A prompt an administrator rewrote is left as it is.
            if (! $current || ! str_contains($current->template, self::OLD)) return;
            $version = (int) DB::table('ai_prompt_versions')->where('feature_code', 'course_lesson_draft')->max('version') + 1;
            DB::table('ai_prompt_versions')->insert([
                'feature_code' => 'course_lesson_draft', 'version' => $version, 'template' => str_replace(self::OLD, str_replace("\r\n", "\n", self::NEW), $current->template),
                'evaluation_reference' => 'ai-course-authoring-rich-lessons', 'output_schema' => $current->output_schema,
                'schema_version' => $current->schema_version, 'published_at' => now(), 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('ai_features')->where('id', $feature->id)->update(['prompt_version' => $version, 'updated_at' => now()]);
        }, 3);
    }

    public function down(): void
    {
        // Published prompt versions are kept for the history of the requests that used them.
        Schema::dropIfExists('ai_course_lesson_pictures');
    }
};
