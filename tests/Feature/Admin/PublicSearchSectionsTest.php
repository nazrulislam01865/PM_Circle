<?php

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Support\Admin\PublicPageContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class PublicSearchSectionsTest extends TestCase
{
    use RefreshDatabase;

    public function test_display_copy_can_change_without_changing_search_types_or_results(): void
    {
        $this->withoutVite();
        PublicPageContent::clear('public-search');
        $this->get('/search?type=articles&q=unlikely-needle')->assertInertia(fn (Assert $p) => $p->where('pageCopy.results.manyResults', 'results'));
        $this->actingAs(User::factory()->create(['is_admin' => true, 'status' => 'active', 'onboarding_step' => 3, 'email_verified_at' => now()]));
        $revision = 0;
        foreach (PublicPageContent::defaults('public-search') as $section => $fields) {
            if ($section === 'results') $fields['empty'] = 'Try another phrase.';
            if ($section === 'filters') $fields['articles'] = 'News articles';
            $this->put('/pmwayadmin/public-pages/public-search/'.$section, ['version' => $revision++, 'content' => $fields])->assertSessionHasNoErrors();
        }
        Auth::logout();
        $this->get('/search?type=articles&q=unlikely-needle')->assertInertia(fn (Assert $p) => $p->component('public/GrowthSearch')
            ->where('pageCopy.results.empty', 'Try another phrase.')->where('pageCopy.filters.articles', 'News articles')
            ->where('query', 'unlikely-needle')->where('selectedType', 'articles')->has('groups.articles', 0));
    }
}
