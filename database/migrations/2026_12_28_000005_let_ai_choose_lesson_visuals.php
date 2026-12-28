<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** AI chooses the visuals of a lesson by itself, and each one records who approved it. */
return new class extends Migration
{
    private const CHANGES = [
        'Real courses mix text with visuals, so use a figure when it explains something faster than sentences would, and use none when plain text is enough. Never add one as decoration and never repeat in text what the figure already shows. At most two figures in a block and four in the lesson.'
            => 'You decide which figures this lesson needs: nobody will ask for them, and a person approves each one before learners see it. Before writing the blocks, go through every idea in the lesson and ask whether a learner would understand it faster by seeing it. Things compared on the same points are a table, amounts or scores side by side are a bar chart, stages that follow each other are a process, a supplied number worth remembering is a statistic, and a place, object, layout or workplace situation is a picture. Choose the kind that suits each idea and use different kinds when the lesson has different needs, instead of always using a table. A lesson that calculates, scores or ranks something normally shows its worked numbers in a table or a bar chart. The visual_direction field is a hint about taste, never a limit on the kinds you may use. Most lessons are clearer with one to four figures, but use none when plain text is enough, never add one as decoration and never repeat in text what the figure already shows. At most two figures in a block.',
        '- Picture suggestion, only when a scene, object or layout is easier to see than to describe: one line "PICTURE: what the picture shows". At most one in the lesson. Describe a concrete scene without any words, labels, logos or real people in it.'
            => '- Picture, when a scene, object, layout or workplace situation is easier to see than to describe: one line "PICTURE: what the picture shows". An illustration is made from this description, so describe one concrete scene and what matters in it, without any words, labels, logos or real people. At most two in the lesson.',
    ];

    public function up(): void
    {
        if (! Schema::hasColumn('ai_course_lessons', 'approved_visuals')) {
            Schema::table('ai_course_lessons', fn (Blueprint $table) => $table->json('approved_visuals')->nullable());
        }
        DB::transaction(function (): void {
            $feature = DB::table('ai_features')->where('code', 'course_lesson_draft')->lockForUpdate()->first();
            if (! $feature) return;
            $current = DB::table('ai_prompt_versions')->where('feature_code', 'course_lesson_draft')->where('version', $feature->prompt_version)->first();
            // A prompt an administrator rewrote is left as it is.
            if (! $current) return;
            foreach (array_keys(self::CHANGES) as $old) {
                if (! str_contains($current->template, $old)) return;
            }
            $version = (int) DB::table('ai_prompt_versions')->where('feature_code', 'course_lesson_draft')->max('version') + 1;
            DB::table('ai_prompt_versions')->insert([
                'feature_code' => 'course_lesson_draft', 'version' => $version, 'template' => strtr($current->template, self::CHANGES),
                'evaluation_reference' => 'ai-course-authoring-own-visuals', 'output_schema' => $current->output_schema,
                'schema_version' => $current->schema_version, 'published_at' => now(), 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('ai_features')->where('id', $feature->id)->update(['prompt_version' => $version, 'updated_at' => now()]);
        }, 3);
    }

    public function down(): void
    {
        // Published prompt versions are kept for the history of the requests that used them.
        if (Schema::hasColumn('ai_course_lessons', 'approved_visuals')) {
            Schema::table('ai_course_lessons', fn (Blueprint $table) => $table->dropColumn('approved_visuals'));
        }
    }
};
