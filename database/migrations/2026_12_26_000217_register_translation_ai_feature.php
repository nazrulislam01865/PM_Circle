<?php

use App\Domain\AI\Services\AiFeatureCatalog;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    // Rules adapted from the ITQAN translation engine.
    private const PROMPT = <<<'PROMPT'
You translate website text from English into the language named in "target_language".
1. Write natural, clear, professional text that an educated reader in the target country uses every day. Keep the meaning and tone. Do not translate word for word, and do not add or leave out information. For Bangla, address the reader politely as "আপনি" and use the common borrowed word when it is what people say (কোর্স, প্রোফাইল, ড্যাশবোর্ড), not a rare literary one.
2. Keep company, product and people's names, email addresses, web addresses and symbols such as %, + and ® as they are.
3. Placeholders such as {0} or {1} stand for a value or for another piece of the same sentence. Keep every placeholder exactly once and place it where the target language needs it.
4. "where" says where the text is shown. Buttons, menu items, labels and headings must stay short. An item may be only part of a sentence; translate it so it reads correctly in that place.
5. Write numbers with the digits 0-9. Keep the end punctuation of a sentence natural for the target language, and add none where the English has none.
6. Return exactly one entry for each item, with its id. Do not add notes, quotes or explanations.
PROMPT;

    public function up(): void
    {
        $code = AiFeatureCatalog::TRANSLATION;
        DB::transaction(function () use ($code): void {
            $version = DB::table('ai_prompt_versions')->where('feature_code', $code)->whereNotNull('published_at')->max('version');
            if ($version === null) {
                $version = (int) DB::table('ai_prompt_versions')->where('feature_code', $code)->max('version') + 1;
                DB::table('ai_prompt_versions')->insert([
                    'feature_code' => $code, 'version' => $version, 'template' => self::PROMPT,
                    'evaluation_reference' => 'website-translation-v1',
                    'output_schema' => json_encode((new AiFeatureCatalog)->schema($code, 1), JSON_THROW_ON_ERROR),
                    'schema_version' => '1', 'published_at' => now(), 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
            // Never replace administrator settings. Start on the connection the newsletter already uses,
            // switched off until an administrator tests it in AI Management.
            $added = DB::table('ai_features')->insertOrIgnore([
                'code' => $code, 'enabled' => false, 'min_plan' => 'staff',
                'model' => (string) DB::table('ai_features')->where('code', 'newsletter_write')->value('model'),
                'max_input_chars' => 20000, 'max_output_tokens' => 5000, 'credit_tariff' => 0, 'tariff_version' => 1,
                'prompt_version' => $version, 'daily_limit' => null, 'created_at' => now(), 'updated_at' => now(),
            ]);
            $credential = DB::table('ai_workspace_feature_routes')->where('feature_code', 'newsletter_write')->value('primary_credential_id');
            if ($added && $credential !== null) {
                DB::table('ai_workspace_feature_routes')->insertOrIgnore([
                    'feature_code' => $code, 'primary_credential_id' => $credential, 'strategy' => 'primary_only', 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
        }, 3);
    }

    public function down(): void
    {
        // Keep prompts, administrator settings and usage history.
    }
};
