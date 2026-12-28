<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Lesson scenarios repeated the author's work context word for word. The lesson prompt now uses it as background only. */
return new class extends Migration
{
    private const OLD = 'Use the work context when supplied, otherwise a fictional workplace example.';

    private const NEW = 'Treat the work context, when supplied, as background for the industry and the roles, not as text to repeat: give every lesson its own situation, people, problem and data for its examples, scenario and questions, and never open them by restating the work context or a case study from the brief. Without a work context use a fictional workplace example.';

    public function up(): void
    {
        DB::transaction(function (): void {
            $feature = DB::table('ai_features')->where('code', 'course_lesson_draft')->lockForUpdate()->first();
            if (! $feature) return;
            $current = DB::table('ai_prompt_versions')->where('feature_code', 'course_lesson_draft')->where('version', $feature->prompt_version)->first();
            // A prompt an administrator rewrote is left as it is.
            if (! $current || ! str_contains($current->template, self::OLD)) return;
            $version = (int) DB::table('ai_prompt_versions')->where('feature_code', 'course_lesson_draft')->max('version') + 1;
            DB::table('ai_prompt_versions')->insert([
                'feature_code' => 'course_lesson_draft', 'version' => $version, 'template' => str_replace(self::OLD, self::NEW, $current->template),
                'evaluation_reference' => 'ai-course-authoring-varied-scenarios', 'output_schema' => $current->output_schema,
                'schema_version' => $current->schema_version, 'published_at' => now(), 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('ai_features')->where('id', $feature->id)->update(['prompt_version' => $version, 'updated_at' => now()]);
        }, 3);
    }

    public function down(): void
    {
        // Published prompt versions are kept for the history of the requests that used them.
    }
};
