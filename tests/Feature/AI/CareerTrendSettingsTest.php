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
        $url = '/admin/ai/career-trends';
        $this->actingAs($member)->get($url)->assertForbidden();
        $this->actingAs($member)->put($url, CareerTrendSettings::defaults())->assertForbidden();
        $this->assertDatabaseMissing('ai_admin_permissions', ['user_id' => $admin->id]);
        $this->actingAs($admin)->get($url)->assertOk();
        $values = array_replace(CareerTrendSettings::defaults(), ['publish_day' => '3', 'publish_time' => '10:30']);
        $this->actingAs($admin)->from($url)->put($url, $values)->assertRedirect($url);
        $this->assertSame($values, app(CareerTrendSettings::class)->get());
        $this->assertDatabaseHas('ai_audit_events', ['actor_id' => $admin->id, 'action' => 'career_trends.settings.update']);
        $this->actingAs($admin)->putJson($url, array_replace($values, ['publishing_mode' => 'auto']))
            ->assertUnprocessable()->assertJsonValidationErrors('publishing_mode');
        $this->assertSame($values, app(CareerTrendSettings::class)->get());
    }

    public function test_title_guidance_is_saved_and_legacy_language_is_forced_to_english(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $url = '/admin/ai/career-trends';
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
        $this->putJson($url, array_replace($values, ['template_title' => str_repeat('a', 1001)]))->assertUnprocessable()->assertJsonValidationErrors('template_title');
    }

    public function test_keyword_only_settings_do_not_require_legacy_topics(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $url = '/admin/ai/career-trends';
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
}
