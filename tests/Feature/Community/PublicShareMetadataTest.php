<?php

namespace Tests\Feature\Community;

use App\Support\PublicShareMetadata;
use Illuminate\Http\Request;
use Tests\TestCase;

final class PublicShareMetadataTest extends TestCase
{
    public function test_guest_page_uses_trusted_origin_and_published_article_values_not_host_header(): void
    {
        config(['app.url' => 'https://pmwaypoint.example', 'launch.enabled' => false]);
        $request = Request::create('https://untrusted.example/newsroom/published-story');
        $page = ['component'=>'newsletter/Show', 'props'=>['issue'=>[
            'slug'=>'published-story', 'title'=>'An actual & safe title', 'summary'=>'Summary',
            'share_cover'=>'https://external.example/untrusted.png',
        ]]];
        $meta = PublicShareMetadata::forPage($request, $page);
        $this->assertSame('An actual & safe title', $meta['title']);
        $this->assertSame('https://pmwaypoint.example/newsroom/published-story', $meta['url']);
        $this->assertSame('https://pmwaypoint.example/images/branding/pmwaypoint.png', $meta['image']);
        $request->setUserResolver(fn () => (object) ['id'=>123]);
        $this->assertNull(PublicShareMetadata::forPage($request, $page));
        $this->assertNull(PublicShareMetadata::forPage(Request::create('/pmwayadmin/newsroom/published-story'), $page));
    }

    public function test_mounted_public_story_and_home_are_resolved_while_invalid_origin_is_rejected(): void
    {
        config(['app.url'=>'https://pmwaypoint.example', 'launch.enabled'=>true]);
        $request = Request::create('/home/newsroom/published-story');
        $meta = PublicShareMetadata::forPage($request, ['component'=>'newsletter/Show', 'props'=>['issue'=>[
            'slug'=>'published-story', 'title'=>'Published', 'share_cover'=>'/newsroom/published-story/cover',
        ]]]);
        $this->assertSame('https://pmwaypoint.example/home/newsroom/published-story/cover', $meta['image']);
        $this->assertSame('https://pmwaypoint.example/home/newsroom/published-story', $meta['url']);
        $home = ['component'=>'public/Home', 'props'=>['content'=>['hero'=>['title'=>'Home title', 'description'=>'Home summary']]]];
        $this->assertSame('Home title', PublicShareMetadata::forPage(Request::create('/home'), $home)['title']);
        config(['app.url'=>'https://example.com/?invalid=1']);
        $this->assertNull(PublicShareMetadata::forPage(Request::create('/home'), $home));
    }
    public function test_public_route_component_pairs_have_metadata_in_both_mount_modes(): void
    {
        $banner = ['title'=>'Fixture heading', 'metaTitle'=>'Fixture heading', 'pageTitle'=>'Fixture heading', 'description'=>'Published description', 'metaDescription'=>'Published description'];
        $props = ['content'=>['helpCentre'=>['title'=>'Public page'], 'complaints'=>['description'=>'Description'], 'banner'=>$banner,'title'=>'Fixture heading','description'=>'Published description','hero'=>['title'=>'Fixture heading','accent'=>'Second line']], 'pageCopy'=>['banner'=>$banner], 'catalogContent'=>['banner'=>$banner], 'legalPage'=>['content'=>['title'=>'Fixture heading','meta_description'=>'Published description']], 'course'=>['slug'=>'published-course','title'=>'Published course','summary'=>'Published description','coverUrl'=>'/images/branding/pmwaypoint.png'], 'event'=>['slug'=>'published-event','title'=>'Published event','description'=>'Published description']];
        $routes = [
            'public/Home'=>'/', 'public/About'=>'/about','public/DiscoverPm'=>'/discover-pm',
            'public/Terms'=>'/terms','public/Privacy'=>'/privacy','public/PolicyNotice'=>'/refund-policy','public/Support'=>'/help-center',
            'public/HowToPurchase'=>'/how-to-purchase','public/Pricing'=>'/pricing','public/ExploreAi'=>'/explore-ai','public/AiResumeAssistant'=>'/ai-resume-assistant',
            'learning/Catalog'=>'/learning','scenarios/Index'=>'/daily-challenge','newsletter/Index'=>'/newsroom','community/Feed'=>'/community',
            'events/Index'=>'/events','exam/Browse'=>'/simulators','exam/Public'=>'/exam-simulator/pmp/details',
            'learning/CourseShow'=>'/learning/courses/published-course','events/Show'=>'/events/published-event',
        ];

        foreach ([false,true] as $mounted) {
            config(['app.url'=>'https://pmwaypoint.example','launch.enabled'=>$mounted]);
            foreach ($routes as $component => $route) {
                $path = ($mounted ? '/home' : '').($mounted && $route === '/' ? '' : $route);
                $meta = PublicShareMetadata::forPage(Request::create($path), ['component'=>$component,'props'=>$props]);
                $this->assertNotNull($meta, $component);
                $this->assertNotEmpty($meta['title'], $component);
                $this->assertSame('https://pmwaypoint.example'.$path, $meta['url']);
                $this->assertSame('https://pmwaypoint.example/images/branding/pmwaypoint.png', $meta['image']);
            }
        }
    }

    public function test_nonpublic_component_mismatch_and_historical_and_checkout_queries_emit_no_metadata(): void
    {
        config(['app.url'=>'https://pmwaypoint.example','launch.enabled'=>false]);
        $props = ['content'=>['helpCentre'=>['title'=>'Public page'], 'complaints'=>['description'=>'Description'], 'banner'=>['title'=>'Private field','metaTitle'=>'Private field']]];
        foreach ([
            ['community/PostShow','/posts/1'], ['public/GrowthSearch','/search?q=secret'],
            ['public/About','/pmwayadmin/about'], ['public/Pricing','/pricing?view=checkout'],
            ['public/Terms','/terms?version=legal-1'], ['public/Support','/contact?view=support'],
            ['exam/MemberSample','/exam-simulator/pmp/details'], ['auth/login','/login'],
        ] as [$component,$path]) {
            $this->assertNull(PublicShareMetadata::forPage(Request::create($path), ['component'=>$component,'props'=>$props]));
        }
        $this->assertNull(PublicShareMetadata::forPage(Request::create('/about','POST'), ['component'=>'public/About','props'=>$props]));
    }
}
