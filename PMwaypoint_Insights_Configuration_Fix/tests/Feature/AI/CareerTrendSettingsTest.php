<?php

namespace Tests\Feature\AI;

use App\Domain\Careers\Services\CareerTrendSettings;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class CareerTrendSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_administrator_can_read_and_change_settings_without_extra_permission(): void
    {
        $this->withoutVite();
        $member = User::factory()->create(['is_admin' => false]);
        $admin = User::factory()->create(['is_admin' => true]);
        $url = '/admin/ai/insights';
        $this->actingAs($member)->get($url)->assertForbidden();
        $this->actingAs($member)->put($url, CareerTrendSettings::defaults())->assertForbidden();
        $this->assertDatabaseMissing('ai_admin_permissions', ['user_id' => $admin->id]);
        $this->actingAs($admin)->get($url)->assertOk();
        $values = array_replace(CareerTrendSettings::defaults(), ['publish_day' => '3', 'publish_time' => '10:30', 'publish_days' => ['3'], 'publish_times' => ['10:30']]);
        $this->actingAs($admin)->from($url)->put($url, $values)->assertRedirect($url);
        $saved = app(CareerTrendSettings::class)->get();
        $this->assertSame('3', $saved['publish_day']);
        $this->assertSame('10:30', $saved['publish_time']);
        $this->assertDatabaseHas('ai_audit_events', ['actor_id' => $admin->id, 'action' => 'career_trends.settings.update']);
        $this->actingAs($admin)->putJson($url, array_replace($values, ['publishing_mode' => 'auto']))
            ->assertUnprocessable()->assertJsonValidationErrors('publishing_mode');
        $this->assertSame($saved, app(CareerTrendSettings::class)->get());
    }

    public function test_title_guidance_is_saved_and_legacy_language_is_forced_to_english(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $url = '/admin/ai/insights';
        $legacy = array_replace(CareerTrendSettings::defaults(), ['language' => 'Bangla']);
        unset($legacy['template_title']);
        DB::table('career_trend_settings')->where('id', 1)->update(['settings' => json_encode($legacy)]);
        $settings = app(CareerTrendSettings::class)->get();
        $this->assertSame('English', $settings['language']);
        $this->assertNotEmpty($settings['template_title']);
        $values = array_replace($settings, ['template_title' => 'Lead with a verified market-specific finding.']);
        unset($values['language']);
        $this->actingAs($admin)->put($url, $values)->assertSessionHasNoErrors();
        $this->assertSame($values['template_title'], app(CareerTrendSettings::class)->get()['template_title']);
        $this->put($url, $values + ['language' => 'Bangla'])->assertSessionHasNoErrors();
        $this->assertSame('English', json_decode(DB::table('career_trend_settings')->where('id', 1)->value('settings'), true)['language']);
        $this->putJson($url, array_replace($values, ['template_title' => str_repeat('a', 10001)]))->assertUnprocessable()->assertJsonValidationErrors('template_title');
    }

    public function test_long_editorial_configuration_is_saved_without_truncation(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $url = '/admin/ai/insights';
        $settings = app(CareerTrendSettings::class)->get();
        $ai = array_intersect_key($settings, array_flip(CareerTrendSettings::sectionFields('ai')));
        $fields = ['template_title', 'template_summary', 'template_tone', 'template_body', 'report_guidance', 'cover_prompt', ...array_keys(CareerTrendSettings::SECTION_GUIDANCE)];
        $longText = str_repeat('a', 10000);
        $ai = array_replace($ai, array_fill_keys($fields, $longText), ['settings_section' => 'ai']);
        $this->actingAs($admin)->put($url, $ai)->assertSessionHasNoErrors();
        $saved = app(CareerTrendSettings::class)->get();
        foreach ($fields as $field) {
            $this->assertSame($longText, $saved[$field], $field);
        }
        $this->putJson($url, array_replace($ai, ['template_body' => $longText.'a']))
            ->assertUnprocessable()->assertJsonValidationErrors('template_body');
        $unlimited = str_repeat('Editorial guidance. ', 1000);
        $this->put($url, array_replace($ai, ['template_article_body' => $unlimited, 'template_key_takeaway' => $unlimited]))->assertSessionHasNoErrors();
        $this->assertSame(trim($unlimited), app(CareerTrendSettings::class)->get()['template_article_body']);
        $this->assertSame(trim($unlimited), app(CareerTrendSettings::class)->get()['template_key_takeaway']);
        $this->put($url, array_replace($ai, ['template_key_takeaway' => '']))->assertSessionHasNoErrors();
        $this->assertSame('', app(CareerTrendSettings::class)->get()['template_key_takeaway']);
    }

    public function test_source_settings_allow_more_than_sixteen_distinct_publisher_domains(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $url = '/admin/ai/insights';
        $settings = app(CareerTrendSettings::class)->get();
        $sources = array_intersect_key($settings, array_flip(CareerTrendSettings::sectionFields('content')));
        $domains = array_map(fn ($n) => 'publisher'.$n.'.example.com', range(1, 60));
        $values = array_replace($sources, [
            'settings_section' => 'content',
            'preferred_domains' => implode(",\n", [...$domains, strtoupper($domains[0])]),
        ]);
        $this->actingAs($admin)->put($url, $values)->assertSessionHasNoErrors();
        $this->assertSame(implode(', ', $domains), app(CareerTrendSettings::class)->get()['preferred_domains']);

        // Saving an unrelated tab must not fail because of the saved publisher count.
        $saved = app(CareerTrendSettings::class)->get();
        $ai = array_intersect_key($saved, array_flip(CareerTrendSettings::sectionFields('ai')));
        $this->put($url, array_replace($ai, ['settings_section' => 'ai']))
            ->assertSessionHasNoErrors();
        $this->assertSame(implode(', ', $domains), app(CareerTrendSettings::class)->get()['preferred_domains']);

        // Invalid input is still rejected without overwriting valid saved settings.
        $this->putJson($url, array_replace($values, ['preferred_domains' => implode(', ', $domains).', https://example.com/article']))
            ->assertUnprocessable()->assertJsonValidationErrors('preferred_domains');
        $this->assertSame(implode(', ', $domains), app(CareerTrendSettings::class)->get()['preferred_domains']);
        $this->putJson($url, array_replace($values, ['preferred_domains' => str_repeat('a', 10001)]))
            ->assertUnprocessable()->assertJsonValidationErrors('preferred_domains');

        // Normalization must not make a valid near-limit list too long to re-save.
        $largeDomains = array_map(fn ($n) => sprintf('publisher%03d.example.com', $n), range(1, 390));
        $compactList = implode(',', $largeDomains);
        $this->assertLessThanOrEqual(10000, strlen($compactList));
        $this->assertGreaterThan(10000, strlen(implode(', ', $largeDomains)));
        $this->put($url, array_replace($values, ['preferred_domains' => $compactList]))->assertSessionHasNoErrors();
        $normalized = app(CareerTrendSettings::class)->get()['preferred_domains'];
        $this->assertSame(implode("\n", $largeDomains), $normalized);
        $this->put($url, array_replace($values, ['preferred_domains' => $normalized]))->assertSessionHasNoErrors();

        // Clearing the optional suggestions restores unrestricted discovery.
        $this->put($url, array_replace($values, ['preferred_domains' => '']))->assertSessionHasNoErrors();
        $this->assertSame('', app(CareerTrendSettings::class)->get()['preferred_domains']);
    }

    public function test_keyword_only_settings_do_not_require_legacy_topics(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $url = '/admin/ai/insights';
        $values = array_replace(CareerTrendSettings::defaults(), [
            'keywords' => 'Risk management, Communication, risk management', 'topics' => [],
        ]);
        $this->actingAs($admin)->put($url, $values)->assertSessionHasNoErrors();
        $saved = app(CareerTrendSettings::class)->get();
        $this->assertSame(['Risk management', 'Communication'], CareerTrendSettings::keywords($saved));
        $this->assertSame([], $saved['topics']);
        $this->putJson($url, array_replace($values, ['keywords' => ', ,']))
            ->assertUnprocessable()->assertJsonValidationErrors('topics');
    }

    public function test_automatic_category_and_two_hundred_rotation_entries(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $url = '/admin/ai/insights';
        $settings = app(CareerTrendSettings::class)->get();
        DB::table('career_trend_settings')->where('id', 1)->update(['settings' => json_encode(array_replace($settings, ['primary_category' => 'AI & Technology']))]);
        $ai = array_intersect_key($settings, array_flip(CareerTrendSettings::sectionFields('ai')));
        $keywords = array_map(fn ($n) => 'Keyword '.$n, range(1, 200));
        $topics = array_map(fn ($n) => 'Topic '.$n, range(1, 200));
        $ai = array_replace($ai, ['settings_section' => 'ai', 'keywords' => implode(', ', $keywords), 'topics' => $topics, 'primary_category' => 'Career Trends']);
        $this->actingAs($admin)->putJson($url, $ai)->assertRedirect();
        $saved = app(CareerTrendSettings::class)->get();
        $this->assertArrayNotHasKey('primary_category', $saved);
        $this->assertArrayNotHasKey('primary_category', json_decode(DB::table('career_trend_settings')->where('id', 1)->value('settings'), true));
        $this->assertSame($keywords, CareerTrendSettings::keywords($saved));
        $this->assertSame($topics, $saved['topics']);
        $this->assertSame(\App\Domain\Careers\Services\CareerTrendArticleTemplate::CATEGORIES, CareerTrendSettings::generationSettings($saved)['categories']);
        $this->putJson($url, array_replace($ai, ['keywords' => implode(', ', [...$keywords, 'Keyword 201'])]))
            ->assertUnprocessable()->assertJsonValidationErrors('keywords');
        $this->putJson($url, array_replace($ai, ['topics' => [...$topics, 'Topic 201']]))
            ->assertUnprocessable()->assertJsonValidationErrors('topics');
    }

    public function test_legacy_research_prices_do_not_block_saving_settings(): void
    {
        $admin = User::factory()->create(['is_admin'=>true]);
        $values = CareerTrendSettings::defaults();
        DB::table('career_trend_settings')->where('id',1)->update(['settings'=>json_encode(array_replace($values,['research_tool_price_usd'=>'1','research_reserve_usd'=>'0.01']))]);
        $this->actingAs($admin)->put('/admin/ai/career-trends',$values)->assertSessionHasNoErrors();
        $saved = app(CareerTrendSettings::class)->get();
        $this->assertArrayNotHasKey('research_tool_price_usd',$saved);
        $this->assertArrayNotHasKey('research_reserve_usd',$saved);
    }
    public function test_insights_ai_tab_saves_multiple_slots_and_source_tab_cannot_replace_them(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $url = '/admin/ai/insights';
        $values = app(CareerTrendSettings::class)->get();
        $ai = array_intersect_key($values, array_flip(CareerTrendSettings::sectionFields('ai')));
        $ai = array_replace($ai, [
            'settings_section' => 'ai', 'generation_mode' => 'multiple', 'frequency' => 'weekly',
            'publish_days' => ['3', '1'], 'publish_times' => ['18:00', '09:00'],
            'publishing_mode' => 'approval', 'automation_enabled' => true,
        ]);
        $this->actingAs($admin)->putJson($url, $ai)->assertRedirect();
        $saved = app(CareerTrendSettings::class)->get();
        $this->assertSame(['1', '3'], $saved['publish_days']);
        $this->assertSame(['09:00', '18:00'], $saved['publish_times']);
        $this->assertTrue($saved['custom_schedule']);
        $this->putJson($url, array_replace($ai, ['publish_times' => ['09:00']]))
            ->assertUnprocessable()->assertJsonValidationErrors('publish_times');
        $this->putJson($url, array_replace($ai, ['publish_times' => ['09:00', '09:00']]))
            ->assertUnprocessable()->assertJsonValidationErrors('publish_times.0');
        $sources = array_intersect_key($saved, array_flip(CareerTrendSettings::sectionFields('content')));
        $this->putJson($url, array_replace($sources, ['settings_section' => 'content', 'publish_times' => ['12:00']]))->assertRedirect();
        $this->assertSame(['09:00', '18:00'], app(CareerTrendSettings::class)->get()['publish_times']);
    }

    public function test_nine_step_configuration_saves_typed_values_and_returns_field_errors(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $url = '/admin/ai/insights';

        $writing = [
            'writing.headlineTarget' => [8, 16],
            'writing.summaryTarget' => [25, 45],
            'writing.readability' => 'Simple professional English',
            'writing.style' => 'Natural editorial',
            'writing.editorialInstructions' => 'Check every material claim against supplied evidence.',
        ];
        $this->actingAs($admin)->putJson($url, [
            'settings_section' => 'configuration',
            'configuration_section' => 4,
            'configuration_json' => json_encode($writing, JSON_THROW_ON_ERROR),
        ])->assertRedirect();

        $saved = app(CareerTrendSettings::class)->get();
        $this->assertSame('Check every material claim against supplied evidence.', $saved['quality_instructions']);
        $this->assertContains(4, $saved['insights_configuration_saved_sections']);
        $this->assertSame($writing, $saved['insights_configuration']['4']);

        $this->putJson($url, [
            'settings_section' => 'configuration',
            'configuration_section' => 4,
            'configuration_json' => json_encode(array_replace($writing, ['writing.headlineTarget' => [20, 8]]), JSON_THROW_ON_ERROR),
        ])->assertUnprocessable()->assertJsonValidationErrors('configuration.writing.headlineTarget');

        $this->assertSame($writing, app(CareerTrendSettings::class)->get()['insights_configuration']['4']);
    }
}
