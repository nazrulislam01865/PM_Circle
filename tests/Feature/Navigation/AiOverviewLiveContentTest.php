<?php

namespace Tests\Feature\Navigation;

use App\Models\HomePageContent;
use App\Models\LearningCourse;
use App\Models\Scenario;
use App\Support\Admin\PageVisibility;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class AiOverviewLiveContentTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_overview_projects_only_published_available_items_without_private_data(): void
    {
        $this->withoutVite();
        config(['newsletter.enabled' => true]);
        $this->scenario('active', 'published', now()->subHour());
        $this->scenario('draft', 'draft', now());
        $this->scenario('future', 'published', now()->addDay());
        $this->scenario('expired', 'published', now(), now()->subMinute());
        LearningCourse::query()->update(['is_published' => false]);
        $this->course('real-course', true, 10);
        $this->course('private-course', false, 0);
        $this->course('workspace-demo-test', true, 0);
        $this->article('released-article', 'published', now()->subHour());
        $this->article('future-article', 'published', now()->addDay());
        $this->article('draft-article', 'draft', now());

        $this->get('/explore-ai')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('public/ExploreAi')
            ->has('publishedItems', 3)
            ->where('publishedItems.challenge.href', '/scenarios/active')
            ->where('publishedItems.learning.href', '/learning/courses/real-course')
            ->where('publishedItems.news.href', '/newsroom/released-article')
            ->missing('publishedItems.challenge.situation')
            ->missing('publishedItems.learning.lessons')
            ->missing('publishedItems.news.body_markdown')
            ->missing('publishedItems.resume')
            ->missing('publishedItems.interview'));
    }

    public function test_the_overview_does_not_expose_items_on_a_disabled_detail_route_or_module(): void
    {
        $this->withoutVite();
        $this->scenario('active', 'published', now()->subHour());
        $this->article('released-article', 'published', now()->subHour());
        config(['newsletter.enabled' => false]);
        HomePageContent::query()->create(['key'=>PageVisibility::KEY, 'content'=>['challenge-details'=>['enabled'=>false]], 'revision'=>1]);
        PageVisibility::clearCache();

        $this->get('/explore-ai')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('newsroomEnabled', false)->missing('publishedItems.challenge')->missing('publishedItems.news'));
    }

    private function scenario(string $slug, string $status, \DateTimeInterface $publishedAt, ?\DateTimeInterface $expiresAt = null): void
    {
        Scenario::query()->create([
            'slug'=>$slug, 'title'=>$slug, 'summary'=>'Public scenario summary', 'situation'=>'Scenario text, not part of a preview.',
            'topics'=>['Project Management'], 'known_facts'=>[], 'focus'=>'Delivery', 'difficulty'=>'Intermediate', 'minutes'=>5,
            'status'=>$status, 'published_at'=>$publishedAt, 'expires_at'=>$expiresAt,
        ]);
    }

    private function course(string $slug, bool $published, int $order): void
    {
        LearningCourse::query()->create([
            'slug'=>$slug,'title'=>$slug,'summary'=>'Public course summary','overview'=>'Course overview','category'=>'Project Management',
            'level'=>'Beginner','minutes'=>20,'thumbnail'=>1,'access_tier'=>'free','is_published'=>$published,
            'objectives'=>[],'outline'=>[],'lessons'=>[], 'sort_order'=>$order,
        ]);
    }

    private function article(string $slug, string $status, \DateTimeInterface $publishedAt): void
    {
        DB::table('newsletter_issues')->insert([
            'mode'=>'manual','kind'=>'analysis','status'=>$status,'category'=>'Project Management','entity_slug'=>'delivery','title'=>$slug,
            'slug'=>$slug,'summary'=>'Public article summary','meta_description'=>'Public article summary','takeaways'=>'[]',
            'body_markdown'=>'Article body, not part of a preview.','sources'=>'[]','confidence'=>90,'hero_alt'=>'Delivery',
            'hero_style'=>'editorial','published_at'=>$publishedAt,'created_at'=>now(),'updated_at'=>now(),
        ]);
    }
}
