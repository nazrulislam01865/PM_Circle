<?php

namespace Tests\Feature\Translation;

use App\Domain\AI\Contracts\AiProvider;
use App\Domain\AI\Services\AiFeatureRouting;
use App\Domain\AI\Services\AiRuntimeSettings;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Translation\StaticDictionary;
use App\Domain\Translation\TranslationAi;
use App\Domain\Translation\TranslationValidator;
use App\Models\AdminRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class WebsiteTranslationTest extends TestCase
{
    use RefreshDatabase;

    private object $provider;

    private string $folder;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        config(['pm-ai.enabled' => true, 'pm-ai.editorial_enabled' => true, 'pm-ai.api_key' => 'test-key', 'pm-ai.allowed_models' => ['gpt-5-nano'],
            'pm-ai.global_daily_budget_usd' => 50, 'pm-ai.global_monthly_budget_usd' => 500, 'pm-ai.editorial_budget_usd' => 50]);
        DB::table('ai_features')->where('code', TranslationAi::FEATURE)->update(['model' => 'gpt-5-nano']);
        DB::table('ai_model_prices')->insert(['model' => 'gpt-5-nano', 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0.1, 'output_usd_per_m' => 4, 'effective_from' => now()->subDay(), 'created_at' => now(), 'updated_at' => now()]);
        $this->folder = sys_get_temp_dir().DIRECTORY_SEPARATOR.'pm-i18n-'.Str::random(8);
        File::ensureDirectoryExists($this->folder);
        config(['translation.files' => ['messages' => $this->folder.'/messages.json', 'dictionary' => $this->folder]]);
        $this->provider = new class implements AiProvider
        {
            public array $calls = [];

            /** @var ?callable(string $text, int $call): string */
            public $answer = null;

            public ?AiFailure $failure = null;

            public function generate(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
            {
                $this->calls[] = compact('instructions', 'context', 'useExternalModeration');
                if ($this->failure) {
                    throw $this->failure;
                }
                $answer = $this->answer ?? fn (string $text): string => 'বাংলা '.$text;

                return ['id' => 'fake', 'model' => $model, 'input_tokens' => 100, 'cached_tokens' => 0, 'output_tokens' => 50,
                    'result' => ['translations' => array_map(fn (array $item) => ['id' => $item['id'], 'text' => $answer($item['text'], count($this->calls))], $context['items'])]];
            }
        };
        $this->app->instance(AiProvider::class, $this->provider);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->folder);
        parent::tearDown();
    }

    private function admin(?array $permissions = null): User
    {
        $role = $permissions === null ? AdminRole::query()->where('is_system', true)->sole() : AdminRole::create(['name' => 'Role '.Str::random(6), 'level' => 10, 'permissions' => $permissions]);

        return User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'admin_role_id' => $role->id]);
    }

    private function enable(): void
    {
        DB::table('ai_features')->where('code', TranslationAi::FEATURE)->update(['enabled' => true]);
    }

    /** Everything is already translated except the given texts. */
    private function messages(array $texts): StaticDictionary
    {
        File::put($this->folder.'/messages.json', json_encode(array_fill_keys($texts, 'button')));
        $dictionary = app(StaticDictionary::class);
        File::put($this->folder.'/bn.json', json_encode(array_map(fn () => 'আগে', array_diff_key($dictionary->messages(), array_flip($texts)))));

        return $dictionary;
    }

    private function dictionary(): array
    {
        return json_decode(File::get($this->folder.'/bn.json'), true);
    }

    public function test_the_connection_is_managed_in_the_ai_workspace_and_must_be_tested_before_it_is_switched_on(): void
    {
        $this->actingAs($this->admin());
        $this->get('/pmwayadmin/ai/translation')->assertOk()->assertInertia(fn (Assert $page) => $page->component('admin/TranslationSettings')
            ->where('connection.code', 'NOT_TESTED')->where('connection.enabled', false)->has('coverage.total'));
        $this->get('/pmwayadmin/ai/workspace/connection/content_translate')->assertOk()->assertJsonPath('feature', 'content_translate')->assertJsonPath('model', 'gpt-5-nano')->assertJsonPath('connection.connected', false);
        $this->get('/pmwayadmin/ai/workspace/features')->assertOk()->assertInertia(fn (Assert $page) => $page->where('features', fn ($features) => collect($features)->firstWhere('code', 'content_translate')['href'] === '/admin/ai/translation'));

        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => true])->assertJsonValidationErrors('enabled');
        $this->postJson('/pmwayadmin/ai/translation/test')->assertOk();
        $this->assertDatabaseHas('ai_requests', ['feature_code' => 'content_translate', 'subject_type' => 'translation_test', 'status' => 'completed', 'input_tokens' => 100]);
        $this->assertCount(1, $this->provider->calls);
        $this->assertSame('content_translate', $this->provider->calls[0]['context']['_ai_feature_code']);
        $this->assertSame('Bangla (Bangladesh)', $this->provider->calls[0]['context']['target_language']);
        $this->assertSame([['id' => '1', 'text' => 'Start learning today', 'where' => 'button']], $this->provider->calls[0]['context']['items']);
        $this->assertFalse($this->provider->calls[0]['useExternalModeration']);
        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => true])->assertOk();
        $this->assertTrue((bool) DB::table('ai_features')->where('code', 'content_translate')->value('enabled'));
        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => false])->assertOk();
        $this->assertFalse((bool) DB::table('ai_features')->where('code', 'content_translate')->value('enabled'));
        $this->get('/pmwayadmin/ai/translation')->assertInertia(fn (Assert $page) => $page->where('connection.connected', true)->where('connection.enabled', false));
    }

    public function test_a_failed_test_is_explained_and_keeps_translation_off(): void
    {
        $this->actingAs($this->admin());
        $this->provider->failure = new AiFailure('PROVIDER_STATUS_UNKNOWN', 503);
        $this->postJson('/pmwayadmin/ai/translation/test')->assertJsonValidationErrors(['connection' => 'did not confirm']);
        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => true])->assertJsonValidationErrors('enabled');
    }

    public function test_a_shape_valid_but_untranslated_probe_is_metered_as_failed(): void
    {
        $this->actingAs($this->admin());
        $this->provider->answer = fn (string $text): string => $text;
        $this->postJson('/pmwayadmin/ai/translation/test')->assertJsonValidationErrors('connection');
        $this->assertDatabaseHas('ai_requests', ['feature_code' => TranslationAi::FEATURE, 'subject_type' => 'translation_test',
            'status' => 'failed', 'error_code' => 'INVALID_AI_RESPONSE', 'input_tokens' => 100, 'output_tokens' => 50]);
        $this->get('/pmwayadmin/ai/translation')->assertInertia(fn (Assert $page) => $page->where('connection.connected', false)->where('connection.code', 'INVALID_AI_RESPONSE'));
        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => true])->assertJsonValidationErrors('enabled');
        $this->assertCount(1, $this->provider->calls);
    }

    public function test_only_ai_administrators_can_open_or_change_it(): void
    {
        $this->actingAs($this->admin(['ai_workspace.view']));
        $this->postJson('/pmwayadmin/ai/translation/test')->assertForbidden();
        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => true])->assertForbidden();
        $this->actingAs($this->admin([]));
        $this->get('/pmwayadmin/ai/translation')->assertForbidden();
        $this->assertSame([], $this->provider->calls);
    }

    public function test_members_cannot_start_a_translation_request(): void
    {
        $this->actingAs(User::factory()->create(['email_verified_at' => now(), 'onboarding_step' => 3]))
            ->postJson('/ai/requests', ['client_request_key' => (string) Str::uuid(), 'feature' => 'content_translate'])->assertJsonValidationErrors('feature');
    }

    public function test_missing_text_is_translated_once_and_stored(): void
    {
        $this->enable();
        $dictionary = $this->messages(['Start now please', 'PMP', 'You have {0} courses']);
        $result = $dictionary->translateMissing('bn', null, fn () => null);

        $this->assertSame(['translated' => 2, 'rejected' => [], 'stopped' => null], $result);
        $this->assertSame('বাংলা You have {0} courses', $this->dictionary()['You have {0} courses']);
        // Protected words are the same in every language, so they are not paid for.
        $this->assertSame('PMP', $this->dictionary()['PMP']);
        $this->assertCount(1, $this->provider->calls);
        $this->assertStringContainsString('PMwaypoint', $this->provider->calls[0]['instructions']);
        $this->assertFalse($this->provider->calls[0]['useExternalModeration']);

        $dictionary->translateMissing('bn', null, fn () => null);
        $this->assertCount(1, $this->provider->calls);
        $this->assertSame($dictionary->coverage('bn')['total'], $dictionary->coverage('bn')['translated']);
    }

    public function test_a_bad_translation_gets_one_more_chance_and_is_otherwise_left_in_english(): void
    {
        $this->enable();
        $dictionary = $this->messages(['Join {0} today', 'Read the full story']);
        $this->provider->answer = fn (string $text, int $call): string => match (true) {
            $text === 'Join {0} today' => 'আজই যোগ দিন',
            $call === 1 => 'Read the full story',
            default => 'পুরো ৫টি গল্প পড়ুন',
        };
        $result = $dictionary->translateMissing('bn', null, fn () => null);

        $this->assertSame(['Join {0} today'], array_keys($result['rejected']));
        $this->assertArrayNotHasKey('Join {0} today', $this->dictionary());
        $this->assertSame('পুরো 5টি গল্প পড়ুন', $this->dictionary()['Read the full story']);
        $this->assertCount(2, $this->provider->calls);
    }

    public function test_a_provider_problem_stops_the_run_without_paying_again(): void
    {
        $this->enable();
        $dictionary = $this->messages(['Start now please']);
        $this->provider->failure = new AiFailure('PROVIDER_STATUS_UNKNOWN', 503);
        $result = $dictionary->translateMissing('bn', null, fn () => null);

        $this->assertNotNull($result['stopped']);
        $this->assertCount(1, $this->provider->calls);
    }

    public function test_the_command_refuses_to_run_while_translation_is_off(): void
    {
        $this->messages(['Start now please']);
        $this->artisan('translation:static')->assertFailed();
        $this->artisan('translation:static', ['locale' => 'xx'])->assertFailed();
        $this->assertSame([], $this->provider->calls);
    }

    public function test_the_validator_protects_values_links_and_brand_names(): void
    {
        $this->assertSame([], TranslationValidator::problems('Join PMwaypoint', 'PMwaypoint-এ যোগ দিন', 'bn'));
        $this->assertNotSame([], TranslationValidator::problems('Join PMwaypoint', 'পিএমওয়েপয়েন্টে যোগ দিন', 'bn'));
        $this->assertNotSame([], TranslationValidator::problems('Get {discount} off', 'ছাড় পান', 'bn'));
        $this->assertNotSame([], TranslationValidator::problems('See https://example.org/a', 'দেখুন https://example.org/b', 'bn'));
        $this->assertNotSame([], TranslationValidator::problems('Join us', '', 'bn'));
    }

    public function test_a_visitor_can_choose_bangla_and_the_admin_area_stays_english(): void
    {
        $this->get('/about')->assertSee('lang="en"', false)->assertInertia(fn (Assert $page) => $page->where('language', 'en'));
        $this->postJson('/language', ['language' => 'xx'])->assertJsonValidationErrors('language');
        $this->postJson('/language', ['language' => 'bn'])->assertNoContent()->assertPlainCookie('pm_language', 'bn');

        $this->withUnencryptedCookie('pm_language', 'bn');
        $this->get('/about')->assertSee('lang="bn"', false)->assertInertia(fn (Assert $page) => $page->where('language', 'bn'));
        $this->get('/pmwayadmin/login')->assertSee('lang="en"', false);
        $this->actingAs($this->admin())->get('/pmwayadmin/ai/translation')->assertSee('lang="en"', false)->assertInertia(fn (Assert $page) => $page->where('language', 'en'));
    }

    public function test_a_member_keeps_the_choice_on_the_account(): void
    {
        $member = User::factory()->create(['email_verified_at' => now(), 'account_preferences' => ['timezone' => 'Asia/Dhaka']]);
        $this->actingAs($member)->postJson('/language', ['language' => 'bn'])->assertNoContent();
        $this->assertSame(['timezone' => 'Asia/Dhaka', 'language' => 'বাংলা'], $member->fresh()->account_preferences);

        // The account wins over what another reader chose in this browser.
        $this->withUnencryptedCookie('pm_language', 'en');
        $this->actingAs($member->fresh())->get('/about')->assertSee('lang="bn"', false);
    }

    private function translationCredential(string $name, bool $enabled): int
    {
        $provider = DB::table('ai_workspace_providers')->where('adapter', 'openai')->where('is_default', true)->value('id');

        return DB::table('ai_workspace_credentials')->insertGetId([
            'slot' => 'api_key', 'name' => $name, 'provider_id' => $provider,
            'secret_encrypted' => Crypt::encryptString('synthetic-'.$name),
            'suffix' => 'fake', 'revision' => 1, 'enabled' => $enabled, 'health_code' => 'OPERATION_VERIFIED',
            'checked_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    private function translationRoute(int $primary, ?int $backup = null): void
    {
        DB::table('ai_workspace_feature_routes')->updateOrInsert(['feature_code' => TranslationAi::FEATURE], [
            'primary_credential_id' => $primary, 'backup_credential_id' => $backup,
            'strategy' => $backup !== null ? 'priority_failover' : 'primary_only',
            'backup_model' => $backup !== null ? 'gpt-5-nano' : null, 'created_at' => now(), 'updated_at' => now(),
        ]);
        app(AiFeatureRouting::class)->forget();
        app(AiRuntimeSettings::class)->forget();
    }

    public function test_rotation_invalidates_old_translation_verification(): void
    {
        $primary = $this->translationCredential('translation-primary', true);
        $this->translationRoute($primary);
        $this->actingAs($this->admin());
        $this->postJson('/pmwayadmin/ai/translation/test')->assertOk();
        $this->get('/pmwayadmin/ai/translation')->assertInertia(fn (Assert $page) => $page->where('connection.connected', true)->where('connection.code', 'OPERATION_VERIFIED'));

        // A saved new revision is a new diagnostic identity, even if the secret was re-entered.
        DB::table('ai_workspace_credentials')->where('id', $primary)->increment('revision');
        $this->get('/pmwayadmin/ai/translation')->assertInertia(fn (Assert $page) => $page->where('connection.connected', false)->where('connection.code', 'NOT_TESTED'));
        $this->postJson('/pmwayadmin/ai/translation/test')->assertOk();

        DB::table('ai_workspace_credentials')->where('id', $primary)->update([
            'secret_encrypted' => Crypt::encryptString('synthetic-translator-rotated'),
            'revision' => 3,
        ]);
        app(AiRuntimeSettings::class)->forget();
        $this->get('/pmwayadmin/ai/translation')->assertInertia(fn (Assert $page) => $page->where('connection.connected', false)->where('connection.code', 'NOT_TESTED'));
        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => true])->assertJsonValidationErrors('enabled');
        $this->assertCount(2, $this->provider->calls);
        $this->postJson('/pmwayadmin/ai/translation/test')->assertOk();
        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => true])->assertOk();
        $this->assertCount(3, $this->provider->calls);
        $identities = DB::table('ai_requests')->where('feature_code', TranslationAi::FEATURE)->where('subject_type', 'translation_test')->pluck('client_key');
        $this->assertCount(3, $identities->unique());
        $this->assertTrue($identities->every(fn (?string $identity) => is_string($identity) && preg_match('/^[a-f0-9]{64}$/D', $identity)));
    }

    public function test_disabled_primary_does_not_test_backup_or_charge_for_a_diagnostic(): void
    {
        $primary = $this->translationCredential('translation-disabled', false);
        $backup = $this->translationCredential('translation-backup', true);
        $this->translationRoute($primary, $backup);
        $this->actingAs($this->admin());
        $this->postJson('/pmwayadmin/ai/translation/test')->assertJsonValidationErrors('connection');
        $this->assertCount(0, $this->provider->calls);
        $this->assertDatabaseMissing('ai_requests', ['feature_code' => TranslationAi::FEATURE, 'subject_type' => 'translation_test']);

        // The separate, already enabled translation generator may use the configured backup.
        $this->enable();
        $dictionary = $this->messages(['Start now please']);
        $result = $dictionary->translateMissing('bn', null, fn () => null);
        $this->assertSame(1, $result['translated']);
        $this->assertCount(1, $this->provider->calls);
        $this->assertDatabaseHas('ai_requests', ['feature_code' => TranslationAi::FEATURE, 'subject_type' => 'translation_static', 'credential_ref' => 'credential:'.$backup, 'status' => 'completed']);
        $this->get('/pmwayadmin/ai/translation')->assertInertia(fn (Assert $page) => $page->where('connection.connected', false));
        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => true])->assertJsonValidationErrors('enabled');
    }

    public function test_model_change_and_old_ledger_rows_require_a_fresh_test(): void
    {
        config(['pm-ai.allowed_models' => ['gpt-5-nano', 'gpt-4.1-mini']]);
        DB::table('ai_model_prices')->insert(['model' => 'gpt-4.1-mini', 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0.1, 'output_usd_per_m' => 4, 'effective_from' => now()->subDay(), 'created_at' => now(), 'updated_at' => now()]);
        $this->actingAs($this->admin());
        $this->postJson('/pmwayadmin/ai/translation/test')->assertOk();
        DB::table('ai_features')->where('code', TranslationAi::FEATURE)->update(['model' => 'gpt-4.1-mini']);
        app(AiRuntimeSettings::class)->forget();
        $this->get('/pmwayadmin/ai/translation')->assertInertia(fn (Assert $page) => $page->where('connection.connected', false)->where('connection.code', 'NOT_TESTED'));
        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => true])->assertJsonValidationErrors('enabled');
        $this->postJson('/pmwayadmin/ai/translation/test')->assertOk();
        $this->assertDatabaseHas('ai_requests', ['feature_code' => TranslationAi::FEATURE, 'subject_type' => 'translation_test', 'model' => 'gpt-4.1-mini', 'status' => 'completed']);
        DB::table('ai_requests')->where('feature_code', TranslationAi::FEATURE)->where('model', 'gpt-4.1-mini')->update(['client_key' => null]);
        $this->get('/pmwayadmin/ai/translation')->assertInertia(fn (Assert $page) => $page->where('connection.connected', false)->where('connection.code', 'NOT_TESTED'));
        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => true])->assertJsonValidationErrors('enabled');
        $this->postJson('/pmwayadmin/ai/translation/test')->assertOk();
        $this->postJson('/pmwayadmin/ai/translation/activate', ['enabled' => true])->assertOk();
        $this->assertCount(3, $this->provider->calls);
    }
}
