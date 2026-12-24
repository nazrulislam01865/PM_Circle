<?php

namespace Tests\Feature\Launch;

use App\Http\Controllers\PublicSite\HomeController;
use App\Models\LaunchSubscriber;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

final class ComingSoonTest extends TestCase
{
    use RefreshDatabase;

    public function test_launch_page_is_isolated_and_existing_home_controller_is_preserved(): void
    {
        config(['launch.launch_at' => '2027-01-05T09:00:00+06:00']);
        Http::preventStrayRequests();
        DB::enableQueryLog();
        DB::flushQueryLog();

        $response = $this->get(route('launch.index'));

        $response->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertSee('class="brand" href="'.url('/').'" aria-label="PMwaypoint home"', false)
            ->assertDontSee('class="brand" href="#"', false)
            ->assertSee('property="og:title" content="PMwaypoint — Your Next Waypoint"', false)
            ->assertSee('property="og:image" content="'.rtrim(config('app.url'), '/').'/images/branding/pmwaypoint.png"', false)
            ->assertSee('<title>PMwaypoint — Your Next Waypoint</title>', false)
            ->assertSee('<meta name="theme-color" content="#211D35">', false)
            ->assertSee('Your next waypoint<span>is almost here.</span>', false)
            ->assertSee('PMwaypoint is coming on 5 January 2027.')
            ->assertSee('5 January 2027 · 9:00 AM (Dhaka)')
            ->assertSee('const LAUNCH_TIMESTAMP = "2027-01-05T09:00:00+06:00";', false)
            ->assertSee('https://www.linkedin.com/company/pmwaypoint/')
            ->assertSeeInOrder(['Challenge your thinking.', 'Stay curious.', 'Grow together.'])
            ->assertSee('Enable JavaScript to see the live countdown.')
            ->assertDontSee('<form', false)
            ->assertDontSee('launch/hero.webp')
            ->assertDontSee('data-page=', false)
            ->assertDontSee('<nav', false)
            ->assertDontSee('build/assets/');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control', ''));
        $this->assertSame(3, substr_count($response->getContent(), '<article class="tile '));
        $queries = DB::getQueryLog();
        $this->assertCount(1, $queries);
        $this->assertStringContainsString('home_page_contents', $queries[0]['query']);
        DB::disableQueryLog();
        $this->assertSame(config('launch.enabled') ? '/home' : '/', route('home', [], false));
        $this->assertSame(HomeController::class.'@index', app('router')->getRoutes()->getByName('home')->getActionName());
        Http::assertNothingSent();
    }

    public function test_unconfirmed_date_does_not_publish_a_fictitious_deadline(): void
    {
        foreach ([null, '', 'not a launch date'] as $value) {
            config(['launch.launch_at' => $value]);
            $this->get(route('launch.index'))->assertOk()
                ->assertSee('const LAUNCH_TIMESTAMP = null;', false)
                ->assertSee('Launch date to be announced.')
                ->assertDontSee('PMwaypoint is coming on ')
                ->assertDontSee('2027-01-05');
        }
    }

    public function test_valid_submission_is_stored_once_and_does_not_create_an_account_or_send_mail(): void
    {
        Mail::fake();
        Http::preventStrayRequests();
        $payload = ['name' => 'Test Visitor', 'profession' => 'Student', 'email' => 'Visitor@Example.com'];
        $first = $this->postJson(route('launch.subscribe'), $payload)->assertOk();
        $second = $this->postJson(route('launch.subscribe'), [...$payload, 'name' => 'Changed name', 'email' => 'visitor@example.com'])->assertOk();

        $this->assertSame($first->json('message'), $second->json('message'));
        $this->assertDatabaseCount('launch_subscribers', 1);
        $this->assertDatabaseHas('launch_subscribers', [
            'full_name' => 'Test Visitor', 'profession' => 'Student', 'email' => 'visitor@example.com', 'notified_at' => null,
        ]);
        $this->assertDatabaseMissing('users', ['email' => 'visitor@example.com']);
        Mail::assertNothingSent();
        Http::assertNothingSent();
    }

    public function test_invalid_and_honeypot_submissions_do_not_write_subscribers(): void
    {
        $this->postJson(route('launch.subscribe'), ['email' => 'not-an-email'])
            ->assertUnprocessable()->assertJsonValidationErrors(['name', 'profession', 'email']);
        $this->postJson(route('launch.subscribe'), ['name' => 'Bot', 'profession' => 'Bot', 'email' => 'bot@example.com', 'website' => 'spam'])
            ->assertUnprocessable()->assertJsonValidationErrors(['website']);
        $this->assertDatabaseCount('launch_subscribers', 0);
    }

    public function test_legacy_form_post_still_saves_and_returns_its_existing_redirect(): void
    {
        $this->post(route('launch.subscribe'), ['name' => 'Visitor', 'profession' => 'Engineer', 'email' => 'visitor@example.com'])
            ->assertStatus(303)->assertRedirect(route('launch.index').'#notify')->assertSessionHas('launch_status');
        $this->assertDatabaseCount('launch_subscribers', 1);
    }

    public function test_subscription_throttling_is_independent_from_other_endpoints(): void
    {
        $payload = ['name' => 'Visitor', 'profession' => 'Engineer', 'email' => 'visitor@example.com'];
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson(route('launch.subscribe'), $payload)->assertOk();
        }
        $this->postJson(route('launch.subscribe'), $payload)->assertStatus(429);
        $this->get(route('launch.index'))->assertOk();
        $this->assertSame(1, LaunchSubscriber::query()->count());
    }
}
