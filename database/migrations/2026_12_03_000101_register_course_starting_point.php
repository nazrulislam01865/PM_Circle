<?php

use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\AI\Services\CourseStartingPoint;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $code = CourseStartingPoint::FEATURE;
        if (DB::table('ai_features')->where('code', $code)->exists()) {
            return;
        }
        $version = (int) DB::table('ai_prompt_versions')->where('feature_code', $code)->max('version') + 1;
        DB::table('ai_prompt_versions')->insert([
            'feature_code' => $code, 'version' => $version,
            'template' => 'Act as a concise course recommendation assistant for PMWaypoint.',
            'evaluation_reference' => 'course-starting-point-v1',
            'output_schema' => json_encode((new AiFeatureCatalog)->schema($code, 1), JSON_THROW_ON_ERROR),
            'schema_version' => '1', 'published_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('ai_features')->insert([
            'code' => $code, 'enabled' => true, 'min_plan' => 'plus', 'model' => 'gpt-5-nano',
            'max_input_chars' => 2000, 'max_output_tokens' => 1200, 'credit_tariff' => 1,
            'tariff_version' => 1, 'prompt_version' => $version, 'daily_limit' => null,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        // Use the established course connection if one has already been selected.
        $courseRoute = DB::table('ai_workspace_feature_routes')->where('feature_code', AiFeatureCatalog::LESSON_ASSISTANT)->first();
        if ($courseRoute?->primary_credential_id) {
            DB::table('ai_workspace_feature_routes')->insert([
                'feature_code' => $code, 'primary_credential_id' => $courseRoute->primary_credential_id,
                'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        $code = CourseStartingPoint::FEATURE;
        if (DB::table('ai_requests')->where('feature_code', $code)->exists()) {
            throw new RuntimeException('Preserve course recommendation AI usage and financial history; use a forward fix.');
        }
        DB::table('ai_workspace_feature_routes')->where('feature_code', $code)->delete();
        DB::table('ai_features')->where('code', $code)->delete();
        DB::table('ai_prompt_versions')->where('feature_code', $code)->delete();
    }
};
