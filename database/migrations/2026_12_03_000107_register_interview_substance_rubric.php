<?php

use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\Interview\InterviewAiReview;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function () {
            $code = InterviewAiReview::FEATURE;
            $feature = DB::table('ai_features')->where('code', $code)->lockForUpdate()->first();
            if (! $feature) return;
            $prompt = DB::table('ai_prompt_versions')->where('feature_code', $code)
                ->where('version', $feature->prompt_version)->first();
            if (! $prompt) return;
            $version = (int) DB::table('ai_prompt_versions')->where('feature_code', $code)->max('version') + 1;
            DB::table('ai_prompt_versions')->insert([
                'feature_code' => $code, 'version' => $version, 'template' => $prompt->template,
                'evaluation_reference' => 'interview-answer-scoring-v3',
                'output_schema' => json_encode((new AiFeatureCatalog())->schema($code, InterviewAiReview::SCHEMA_VERSION), JSON_THROW_ON_ERROR),
                'schema_version' => (string) InterviewAiReview::SCHEMA_VERSION,
                'published_at' => now(), 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('ai_features')->where('id', $feature->id)->update(['prompt_version' => $version, 'updated_at' => now()]);
        });
    }

    public function down(): void
    {
        throw new RuntimeException('Interview scoring is a forward-only prompt upgrade; retain evaluation history.');
    }
};
