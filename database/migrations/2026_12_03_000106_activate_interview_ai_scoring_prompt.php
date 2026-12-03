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
            $version = (int) DB::table('ai_prompt_versions')->where('feature_code', $code)->max('version') + 1;
            DB::table('ai_prompt_versions')->insert([
                'feature_code' => $code, 'version' => $version,
                'template' => 'Act as a professional interview coach. Evaluate the actual saved answer and provide concise, specific, constructive feedback appropriate to the target role. Follow the mandatory scoring rubric and output schema.',
                'evaluation_reference' => 'interview-answer-scoring-v2',
                'output_schema' => json_encode((new AiFeatureCatalog())->schema($code, 2), JSON_THROW_ON_ERROR),
                'schema_version' => '2', 'published_at' => now(), 'created_at' => now(), 'updated_at' => now(),
            ]);
            // Preserve the selected model, credential, tariff and feature enablement.
            DB::table('ai_features')->where('code', $code)->update(['prompt_version' => $version, 'updated_at' => now()]);
        });
    }

    public function down(): void
    {
        throw new RuntimeException('Interview AI scoring is a forward-only prompt upgrade; retain evaluation history.');
    }
};
