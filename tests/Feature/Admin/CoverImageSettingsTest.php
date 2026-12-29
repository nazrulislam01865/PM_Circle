<?php

namespace Tests\Feature\Admin;

use App\Domain\AI\Services\ImageRules;
use App\Domain\DailyChallenge\Services\WorkspaceRules;
use App\Domain\Newsletter\Services\NewsletterSettings;
use App\Models\User;
use Database\Seeders\DailyChallengeAiSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class CoverImageSettingsTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = '/pmwayadmin/ai/daily-challenge/workspace';

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DailyChallengeAiSeeder::class);
        $this->actingAs(User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now()]));
        $this->withoutVite();
        Http::preventStrayRequests();
    }

    private function schedule(array $data): \Illuminate\Testing\TestResponse
    {
        return $this->put(self::BASE.'/settings', $data + ['tab' => 'schedule', 'enabled' => false, 'auto_publish' => false, 'generate_time' => '07:00', 'publish_time' => '08:00', 'expiry_hours' => 24]);
    }

    private function eligible(string $date): bool
    {
        return WorkspaceRules::eligibleDay(DB::table('daily_challenge_settings')->find(1), $date);
    }

    public function test_publishing_can_use_several_weekdays_or_specific_dates(): void
    {
        $this->schedule(['frequency' => 'custom', 'publish_days' => []])->assertSessionHasErrors('publish_days');
        $this->schedule(['frequency' => 'custom', 'publish_days' => [4, 7, 2]])->assertSessionHasNoErrors();
        $this->assertTrue($this->eligible('2027-01-03'));   // Sunday
        $this->assertTrue($this->eligible('2027-01-05'));   // Tuesday
        $this->assertFalse($this->eligible('2027-01-04'));  // Monday

        $this->schedule(['frequency' => 'dates', 'publish_dates' => []])->assertSessionHasErrors('publish_dates');
        $this->schedule(['frequency' => 'dates', 'publish_dates' => ['2027-01-20', '2027-01-11']])->assertSessionHasNoErrors();
        $this->assertTrue($this->eligible('2027-01-11'));
        $this->assertFalse($this->eligible('2027-01-12'));

        $this->schedule(['frequency' => 'daily', 'start_date' => '2027-01-10'])->assertSessionHasNoErrors();
        $this->assertFalse($this->eligible('2027-01-09'));
        $this->assertTrue($this->eligible('2027-01-10'));
    }

    public function test_daily_image_template_is_saved_and_previewed_without_a_paid_request(): void
    {
        $rules = ['styles' => ['flat', '3d'], 'colors' => ['#5736D9'], 'people' => 'none'] + ImageRules::defaults();
        $this->put(self::BASE.'/settings', ['tab' => 'image', 'cover_enabled' => true, 'cover_prompt' => 'Use metaphors.', 'image_rules' => ['styles' => []] + $rules])
            ->assertSessionHasErrors('image_rules.styles');
        $this->put(self::BASE.'/settings', ['tab' => 'image', 'cover_enabled' => true, 'cover_prompt' => 'Use metaphors.', 'image_rules' => $rules])
            ->assertSessionHasNoErrors();
        $saved = WorkspaceRules::get(DB::table('daily_challenge_settings')->find(1));
        $this->assertSame(['flat', '3d'], $saved['image_rules']['styles']);
        $this->assertSame('Use metaphors.', $saved['cover_prompt']);

        $prompt = $this->postJson(self::BASE.'/image-preview', ['image_rules' => $rules, 'instructions' => 'Use metaphors.', 'sample' => 'delay', 'seed' => 1, 'generate' => false])
            ->assertOk()->json('prompt');
        $this->assertStringContainsString(ImageRules::STYLES['3d'], $prompt);
        $this->assertStringContainsString('#5736D9', $prompt);
        $this->assertStringContainsString('Show no people', $prompt);
        $this->assertStringContainsString('Use metaphors.', $prompt);
        $this->assertDatabaseCount('ai_requests', 0);
        Http::assertNothingSent();
    }

    public function test_test_image_reports_a_missing_connection_without_spending(): void
    {
        config()->set(['pm-ai.enabled' => true, 'pm-ai.editorial_enabled' => true, 'pm-ai.editorial_image_api_key' => null]);
        $this->postJson(self::BASE.'/image-preview', ['image_rules' => ImageRules::defaults(), 'sample' => 'delay', 'seed' => 0, 'generate' => true])
            ->assertStatus(422);
        $this->assertDatabaseCount('ai_requests', 0);
        Http::assertNothingSent();
    }

    public function test_newsletter_keeps_its_image_settings(): void
    {
        config()->set('newsletter.enabled', true);
        $version = (int) app(NewsletterSettings::class)->record()->version;
        $rules = ImageRules::defaults(['isometric']);
        $this->putJson('/pmwayadmin/newsroom/settings', ['version' => $version, 'settings' => array_replace(NewsletterSettings::defaults(), ['image_rules' => $rules, 'image_instructions' => 'Calm scenes.'])])
            ->assertOk();
        $saved = app(NewsletterSettings::class)->get();
        $this->assertSame(['isometric'], $saved['image_rules']['styles']);
        $this->assertSame('Calm scenes.', $saved['image_instructions']);
        $this->postJson('/pmwayadmin/newsroom/image-preview', ['image_rules' => $rules, 'sample' => 'priorities', 'seed' => 0, 'generate' => false])
            ->assertOk()->assertJsonPath('prompt', fn (string $prompt) => str_contains($prompt, ImageRules::STYLES['isometric']));
    }
}
