<?php

namespace Tests\Feature\Navigation;

use App\Models\Scenario;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class HomeRedesignTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_released_public_previews_are_sent_to_home(): void
    {
        $this->withoutVite();
        config(['newsletter.enabled' => true]);
        foreach (['open', 'expired', 'future'] as $state) {
            Scenario::create([
                'slug' => $state, 'title' => $state, 'summary' => 'Summary', 'situation' => 'Situation',
                'known_facts' => [], 'topics' => [], 'focus' => 'Scope', 'status' => 'published',
                'published_at' => $state === 'future' ? now()->addDay() : now()->subDay(),
                'expires_at' => $state === 'expired' ? now()->subHour() : now()->addDay(),
            ]);
        }
        foreach (['published', 'pending_review'] as $status) {
            DB::table('newsletter_issues')->insert([
                'mode' => 'manual', 'kind' => 'evergreen', 'status' => $status, 'category' => 'Agile & Scrum',
                'entity_slug' => 'sprint-reviews', 'title' => $status, 'slug' => str_replace('_', '-', $status),
                'summary' => 'Summary', 'meta_description' => 'Meta', 'takeaways' => '[]', 'body_markdown' => 'Text',
                'sources' => '[]', 'confidence' => 80, 'hero_alt' => 'Shapes', 'hero_style' => 'minimal',
                'cover_status' => 'fallback', 'published_at' => now(), 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
        $this->get('/')->assertOk()->assertInertia(fn ($page) => $page
            ->component('public/Home')->where('challenge.slug', 'open')->missing('challenge.situation')
            ->where('activity.challenges', 2)->where('activity.stories', 1)->where('stories.0.minutes', 1)
            ->has('stories', 1)->where('stories.0.slug', 'published')->missing('stories.0.body_markdown'));
        config(['newsletter.enabled' => false]);
        $this->get('/')->assertInertia(fn ($page) => $page->where('newsEnabled', false)->where('activity.stories', null)->has('stories', 0));
    }
}
