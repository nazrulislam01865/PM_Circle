<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** A lesson about a place, layout or situation gets a picture, even when it also has a table or chart. */
return new class extends Migration
{
    private const OLD = '- Picture, when a scene, object, layout or workplace situation is easier to see than to describe: one line "PICTURE: what the picture shows".';

    private const NEW = '- Picture: include one whenever the lesson deals with a physical place, an object, a floor or screen layout, or a workplace situation that a learner would understand better by seeing it, even when the lesson also has a table, chart or process. A table of the same items does not replace it. Leave it out only when the lesson is purely about ideas or numbers. Write one line "PICTURE: what the picture shows".';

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
                'evaluation_reference' => 'ai-course-authoring-lesson-pictures', 'output_schema' => $current->output_schema,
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
