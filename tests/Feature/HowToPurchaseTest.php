<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\Admin\SiteFooterContent;
use App\Support\Exam\PmpPublicContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class HowToPurchaseTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        PmpPublicContent::clearCache();
    }

    public function test_guests_can_open_the_purchase_guide(): void
    {
        $this->get(route('how-to-purchase'))->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('public/HowToPurchase')
                ->has('siteFooter')->where('memberShell', null));
    }

    public function test_members_can_open_the_same_purchase_guide(): void
    {
        $member = User::factory()->create(['onboarding_step' => 3, 'email_verified_at' => now()]);
        $this->actingAs($member)->get(route('how-to-purchase'))->assertOk()
            ->assertInertia(fn (Assert $page) => $page->component('public/HowToPurchase')
                ->has('siteFooter')->has('memberShell.member')->has('memberShell.plan'));
    }

    public function test_default_footer_links_to_the_new_guide(): void
    {
        $columns = collect(PmpPublicContent::defaults()['footer']['columns']);
        $link = $columns->pluck('links')->collapse()->firstWhere('label', 'How to Purchase');
        $this->assertSame('/how-to-purchase', $link['href']);
    }

    public function test_saved_footer_resolves_only_the_old_purchase_placeholder(): void
    {
        $footer = ['columns' => [['title' => 'Plans', 'visible' => true, 'links' => [
            ['label' => 'How to Purchase', 'href' => '/pricing'],
            ['label' => 'Compare Plans', 'href' => '/pricing'],
            ['label' => 'How to Purchase', 'href' => 'https://example.com/guide'],
        ]]]];
        $expected = $footer;
        $expected['columns'][0]['links'][0]['href'] = '/how-to-purchase';

        $this->assertSame($expected, SiteFooterContent::resolvePurchaseGuide($footer));
        $this->assertSame($expected, PmpPublicContent::withDefaults([SiteFooterContent::KEY => $footer])['footer']);
    }
}
