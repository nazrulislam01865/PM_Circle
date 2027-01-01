<?php

namespace Tests\Feature\Admin;

use App\Domain\AI\Contracts\AiProvider;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Newsletter\Jobs\GenerateNewsletterCover;
use App\Domain\Newsletter\Jobs\GenerateNewsletterPicture;
use App\Domain\Newsletter\Services\NewsletterCallout;
use App\Domain\Newsletter\Services\NewsletterHttp;
use App\Domain\Newsletter\Services\NewsletterPictures;
use App\Domain\Newsletter\Services\NewsletterPipeline;
use App\Domain\Newsletter\Services\NewsletterReview;
use App\Domain\Newsletter\Services\NewsletterSettings;
use App\Models\AdminRole;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

final class NewsletterPicturesTest extends TestCase
{
    use RefreshDatabase;

    private const MODEL = 'gpt-image-newsroom-cover-test';

    private const IMAGE = 'UklGRlwAAABXRUJQVlA4TE8AAAAv/8XXAAfQ+973vv8BAUnS//9kRP8z/vOf//znP//5z3/+85///Oc///nPf/7zn//85z//+c9//vOf//znP//5z3/+85///Oc///nP/00AAA==';

    private const OTHER = 'UklGRlwAAABXRUJQVlA4TE8AAAAv/8XXAAdQ6R6Xvf8BAUnS//9kRP8z/vOf//znP//5z3/+85///Oc///nPf/7zn//85z//+c9//vOf//znP//5z3/+85///Oc///nP/00AAA==';

    private object $provider;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-22 08:15', 'Asia/Dhaka'));
        Queue::fake();
        Mail::fake();
        Http::preventStrayRequests();
        Storage::fake('local');
        config(['newsletter.enabled' => true, 'pm-ai.enabled' => true, 'pm-ai.editorial_enabled' => true, 'pm-ai.api_key' => 'test-key', 'pm-ai.allowed_models' => ['gpt-5-nano'],
            'pm-ai.editorial_image_api_key' => 'synthetic-cover-key', 'pm-ai.daily_cover_budget_hold_usd' => 0.30,
            'pm-ai.global_daily_budget_usd' => 50, 'pm-ai.global_monthly_budget_usd' => 500, 'pm-ai.editorial_budget_usd' => 50]);
        DB::table('ai_features')->whereIn('code', ['newsletter_scan', 'newsletter_write'])->update(['enabled' => true, 'model' => 'gpt-5-nano']);
        DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->update(['credential_id' => null, 'model' => self::MODEL, 'image_size' => '1536x864']);
        DB::table('ai_workspace_models')->insert(['code' => self::MODEL, 'name' => 'Synthetic', 'enabled' => true, 'capability' => 'Image generation', 'availability' => 'Active', 'created_at' => now(), 'updated_at' => now()]);
        foreach (['gpt-5-nano', self::MODEL] as $model) {
            DB::table('ai_model_prices')->insert(['model' => $model, 'input_usd_per_m' => 1, 'cached_input_usd_per_m' => 0, 'output_usd_per_m' => 2, 'effective_from' => now()->subDay(), 'created_at' => now(), 'updated_at' => now()]);
        }
        DB::table('ai_workspace_feature_routes')->where('feature_code', 'newsletter_write')->update(['daily_usd' => 20]);
        foreach (['global_daily_budget_usd' => 50, 'global_monthly_budget_usd' => 500, 'editorial_budget_usd' => 50] as $scope => $value) {
            DB::table('ai_workspace_limits')->updateOrInsert(['scope' => $scope], ['daily_usd' => $value]);
        }
        app(\App\Domain\AI\Services\AiRuntimeSettings::class)->forget();
        app(\App\Domain\AI\Services\AiFeatureRouting::class)->forget();
        $this->app->instance(NewsletterHttp::class, new class extends NewsletterHttp
        {
            public function __construct() {}

            public function live(string $url): bool
            {
                return true;
            }
        });
        $this->provider = new class implements AiProvider
        {
            public array $calls = [];

            public array $queue = [];

            public function generate(string $model, string $instructions, array $context, array $schema, int $maxOutputTokens, bool $useExternalModeration = true): array
            {
                $this->calls[] = [$instructions, $context];
                $next = array_shift($this->queue) ?? throw new AiFailure('INVALID_PROVIDER_RESPONSE', 503);

                return ['id' => 'fake', 'model' => $model, 'result' => $next, 'input_tokens' => 400, 'cached_tokens' => 0, 'output_tokens' => 50];
            }
        };
        $this->app->instance(AiProvider::class, $this->provider);
    }

    private function admin(?array $permissions = null): User
    {
        $role = $permissions === null ? AdminRole::query()->where('is_system', true)->sole() : AdminRole::create(['name' => 'Limited', 'level' => 10, 'permissions' => $permissions]);

        return User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'admin_role_id' => $role->id]);
    }

    private function settings(array $changes = [], bool $active = false): void
    {
        app(NewsletterSettings::class)->record();
        DB::table('newsletter_settings')->where('id', 1)->update(['settings' => json_encode(array_replace(NewsletterSettings::defaults(), $changes)), 'automation_active' => $active, 'automation_changed_at' => now()->subHour()]);
    }

    private function issue(array $changes = []): int
    {
        return DB::table('newsletter_issues')->insertGetId(['mode' => 'manual', 'kind' => 'evergreen', 'status' => 'pending_review', 'category' => 'Agile & Scrum', 'entity_slug' => 'sprint-reviews', 'title' => 'Better sprint reviews', 'slug' => 'better-sprint-reviews',
            'summary' => 'Summary.', 'meta_description' => 'Meta.', 'takeaways' => '["One","Two","Three"]', 'body_markdown' => "## Start\n\nText", 'sources' => '[]', 'confidence' => 80, 'hero_alt' => 'Shapes', 'hero_style' => 'minimal', 'cover_status' => 'fallback', 'created_at' => now(), 'updated_at' => now(), ...$changes]);
    }

    private function covered(array $changes = []): int
    {
        Storage::disk('local')->put('newsletters/cover.webp', base64_decode(self::IMAGE));

        return $this->issue(['cover_status' => 'ready', 'cover_path' => 'newsletters/cover.webp', ...$changes]);
    }

    private function images(string ...$bytes): void
    {
        $sequence = Http::sequence();
        foreach ($bytes as $image) {
            $sequence->push(['data' => [['b64_json' => $image]], 'usage' => ['input_tokens' => 10, 'output_tokens' => 20]]);
        }
        Http::fake([config('pm-ai.endpoint').'/images/*' => $sequence]);
    }

    private function picture(int $issue, array $changes = []): int
    {
        return DB::table('newsletter_pictures')->insertGetId(['issue_id' => $issue, 'slot' => fake()->uuid(), 'status' => 'queued', 'description' => 'Two planners at a table', 'created_at' => now(), 'updated_at' => now(), ...$changes]);
    }

    private function make(int $picture): void
    {
        app()->call([new GenerateNewsletterPicture($picture), 'handle']);
    }

    public function test_ai_suggests_a_picture_that_waits_for_the_cover_and_is_drawn_from_it(): void
    {
        $this->settings(['mode' => 'auto', 'confidence' => 50], true);
        $url = 'https://example.org/story';
        DB::table('newsletter_sources')->insert(['canonical_url' => $url, 'url_hash' => hash('sha256', $url), 'domain' => 'example.org', 'title' => 'Retailer finishes cloud ERP migration', 'snippet' => 'Leaders describe it.', 'published_at' => now('UTC')->startOfDay(), 'created_at' => now(), 'updated_at' => now()]);
        $body = "## Context\n\n".trim(str_repeat('planning ', 680))."\n\n> [!PICTURE] 999\n> Two planners compare a printed schedule beside a loading dock\n> Plans meet reality at the dock\n\nMore.\n\n> [!PICTURE]\n> A second scene over the limit\n\n| Step | Owner |\n|---|---|\n| Plan | Lead |";
        $this->provider->queue = [
            ['ranked' => [['index' => 1, 'category' => 'Project Management', 'entity' => 'Retailer ERP migration', 'similarity' => 5, 'breaking' => false, 'safe' => true, 'relevance' => 92]]],
            ['title' => 'What one retailer learned', 'entity' => 'Retail ERP programme', 'summary' => 'A short summary.', 'takeaways' => ['One point', 'Two point', 'Three point'], 'body_markdown' => $body, 'hero_alt' => 'A warehouse', 'meta_description' => 'Meta.', 'seo_slug' => 'retailer-learned', 'confidence' => 90,
                'presentation' => ['layout' => 'briefing', 'blocks' => ['hero', 'body'], 'highlight' => null], 'reference_keys' => ['pmbok'], 'tags' => ['ERP', 'Retail', 'Cutover planning']],
        ];
        $this->artisan('newsletter:prepare')->assertSuccessful();
        app(NewsletterPipeline::class)->run((int) DB::table('newsletter_runs')->value('id'));

        [$instructions, $context] = $this->provider->calls[1];
        $this->assertSame(1, $context['enrichment']['pictures']);
        $this->assertStringContainsString('> [!PICTURE]', $instructions);
        $issue = DB::table('newsletter_issues')->first();
        $picture = DB::table('newsletter_pictures')->sole();
        $this->assertSame('waiting', $picture->status);
        $this->assertSame([(int) $picture->id], array_column(NewsletterPictures::blocks($issue->body_markdown), 'id'));
        $this->assertStringNotContainsString('999', $issue->body_markdown);
        $this->assertStringContainsString($issue->body_markdown, json_decode(DB::table('newsletter_issue_versions')->value('payload'), true)['body_markdown']);
        Queue::assertNotPushed(GenerateNewsletterPicture::class);

        $this->images(self::IMAGE, self::OTHER);
        app()->call([new GenerateNewsletterCover($issue->id), 'handle']);
        Queue::assertPushed(GenerateNewsletterPicture::class, 1);
        // The article is due, but its picture is still on the way.
        $this->travelTo(CarbonImmutable::parse('2026-12-22 08:31', 'Asia/Dhaka'));
        DB::table('newsletter_pictures')->update(['updated_at' => now()]);
        $this->assertSame(0, app(NewsletterReview::class)->publishDue());
        $this->make($picture->id);
        $this->make($picture->id); // a repeated job cannot pay twice
        Http::assertSentCount(2);
        $request = Http::recorded()[1][0];
        $this->assertStringEndsWith('/images/edits', $request->url());
        $this->assertCount(1, $request->data()['images']);
        $this->assertStringContainsString(self::IMAGE, $request->data()['images'][0]['image_url']);
        $this->assertStringContainsString('the cover of this article', $request->data()['prompt']);
        $this->assertStringContainsString('loading dock', $request->data()['prompt']);
        $this->assertDatabaseHas('newsletter_pictures', ['id' => $picture->id, 'status' => 'ready', 'style_key' => DB::table('newsletter_issues')->value('cover_path')]);
        $this->assertSame(1, app(NewsletterReview::class)->publishDue());

        $slug = DB::table('newsletter_issues')->value('slug');
        $this->get("/newsroom/$slug")->assertInertia(fn ($page) => $page->where('issue.html', fn (string $html) => str_contains($html, "/newsroom/$slug/pictures/$picture->id")
            && str_contains($html, 'alt="Two planners compare a printed schedule beside a loading dock"') && str_contains($html, 'Plans meet reality at the dock') && str_contains($html, 'AI-generated illustration') && ! str_contains($html, 'PICTURE')));
        $this->get("/newsroom/$slug/pictures/$picture->id")->assertOk()->assertHeader('Content-Type', 'image/webp');
    }

    public function test_a_shared_size_that_is_not_widescreen_still_gets_a_widescreen_picture(): void
    {
        DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->update(['image_size' => '1536x1024']);
        $this->images(self::IMAGE);
        $this->make($this->picture($this->covered()));

        Http::assertSent(fn ($request) => $request->data()['size'] === '1536x864');
        $this->assertSame('1536x1024', DB::table('ai_workspace_slots')->where('slot', 'editorial_image_api_key')->value('image_size'));
    }

    public function test_no_pictures_are_asked_for_when_they_are_off_or_cannot_be_made(): void
    {
        $this->assertSame(1, NewsletterPictures::limit(NewsletterSettings::defaults()));
        $this->assertSame(0, NewsletterPictures::limit([...NewsletterSettings::defaults(), 'pictures' => 0]));
        $this->assertSame(0, NewsletterPictures::limit([...NewsletterSettings::defaults(), 'visuals' => 'when_data']));
        $this->assertSame("One.\n\nTwo.", NewsletterPictures::suggested("One.\n\n> [!PICTURE]\n> A scene\n\nTwo.", 0));
        $this->assertSame(NewsletterReview::words('One two.'), NewsletterReview::words("One two.\n\n> [!PICTURE]\n> A scene with words"));
        $this->assertFalse(NewsletterCallout::hasRenderableVisual("> [!PICTURE] 4\n> A scene"));
    }

    public function test_only_finished_pictures_of_this_article_reach_readers_and_their_text_is_escaped(): void
    {
        $block = "Before.\n\n> [!PICTURE] 7\n> A \"scene\" <script>alert(1)</script>\n> Caption <b>\n\nAfter.";
        $html = NewsletterReview::html($block, [7 => '/p/7?a=1&b=2']);
        $this->assertStringContainsString('<img src="/p/7?a=1&amp;b=2" alt="A &quot;scene&quot; &lt;script&gt;', $html);
        $this->assertStringNotContainsString('<script', $html);
        $this->assertStringContainsString('<span>Caption &lt;b&gt;</span>', $html);
        $hidden = NewsletterReview::html($block);
        $this->assertStringNotContainsString('figure', $hidden);
        $this->assertStringNotContainsString('nlpicture', $hidden);
        $this->assertStringNotContainsString('nlpicture', NewsletterReview::html("```\n$block\n```", [7 => '/p/7']));
        $this->assertStringContainsString('After.', $hidden);
    }

    public function test_an_editor_makes_changes_and_restores_pictures_without_touching_the_live_article(): void
    {
        $this->settings();
        $this->actingAs($this->admin());
        $issue = $this->covered();
        $post = fn (array $data) => $this->postJson("/pmwayadmin/newsroom/issues/$issue/pictures", $data);
        $post(['description' => 'x'])->assertUnprocessable();
        $first = $post(['description' => 'Two planners at a loading dock'])->assertStatus(202)->assertJsonPath('issue.pictures.0.status', 'queued')->json('id');
        $post(['description' => 'Two planners at a loading dock', 'from' => $first])->assertStatus(409);
        $this->images(self::IMAGE, self::OTHER);
        $this->make($first);
        $this->assertSame(1, (int) DB::table('newsletter_issues')->value('revision'), 'A finished picture never changes the article or its revision.');
        $this->get("/pmwayadmin/newsroom/issues/$issue/pictures/$first")->assertOk();

        $second = $post(['description' => 'Two planners at a loading dock', 'from' => $first, 'change' => 'Remove the laptop'])->assertStatus(202)->json('id');
        $this->make($second);
        $request = Http::recorded()[1][0];
        $this->assertCount(2, $request->data()['images'], 'The picture to change comes first, the cover to match second.');
        $this->assertStringContainsString('Remove the laptop', $request->data()['prompt']);
        $rows = DB::table('newsletter_pictures')->orderBy('id')->get();
        $this->assertSame($rows[0]->slot, $rows[1]->slot);

        // Published text names the first version; the second is private until the text that names it is released.
        $body = fn (int $id) => "## Start\n\nText\n\n> [!PICTURE] $id\n> Two planners at a loading dock";
        DB::table('newsletter_issues')->where('id', $issue)->update(['status' => 'published', 'published_at' => now(), 'body_markdown' => $body($first)]);
        $this->get("/newsroom/better-sprint-reviews/pictures/$first")->assertOk();
        $this->get("/newsroom/better-sprint-reviews/pictures/$second")->assertNotFound();
        $preview = $this->postJson('/pmwayadmin/newsroom/render', ['issue' => $issue, 'blocks' => [$body($second), "> [!BAR] Delays by cause\n> A | 1\n> B | 2"]])->assertOk()->json('blocks');
        $this->assertStringContainsString("/pmwayadmin/newsroom/issues/$issue/pictures/$second", $preview[0]);
        $this->assertStringContainsString('<figcaption>Delays by cause</figcaption>', $preview[1]);

        // A new cover makes earlier pictures a mismatch the editor is told about.
        Storage::disk('local')->put('newsletters/new.webp', 'x');
        DB::table('newsletter_issues')->where('id', $issue)->update(['cover_path' => 'newsletters/new.webp']);
        $this->getJson("/pmwayadmin/newsroom/issues/$issue")->assertJsonPath('issue.pictures.0.matches', false);

        $this->actingAs($this->admin(['newsletter.view']));
        $post(['description' => 'Two planners at a loading dock'])->assertForbidden();
    }

    public function test_unfinished_pictures_hold_or_warn_before_publishing_and_failures_are_explained(): void
    {
        $this->settings();
        $issue = $this->covered();
        $id = $this->picture($issue);
        DB::table('newsletter_issues')->where('id', $issue)->update(['body_markdown' => "## Start\n\nText\n\n> [!PICTURE] $id\n> Two planners at a table"]);
        $inspect = fn () => app(NewsletterReview::class)->inspect($issue, 1, app(NewsletterSettings::class)->get());
        $this->assertContains('A picture in the article is still being made.', $inspect()['blocking']);
        Http::fake(['*' => Http::response(['error' => ['code' => 'invalid']], 400)]);
        $this->make($id);
        $this->assertDatabaseHas('newsletter_pictures', ['id' => $id, 'status' => 'failed', 'path' => null]);
        $this->assertNotEmpty(array_filter($inspect()['warnings'], fn (string $line) => str_contains($line, 'was not made')));
        $this->actingAs($this->admin())->getJson("/pmwayadmin/newsroom/issues/$issue")->assertJsonPath('issue.pictures.0.url', null)->assertJson(fn ($json) => $json->where('issue.pictures.0.message', fn ($text) => filled($text))->etc());

        // An unclear answer may have been charged, so it is kept apart and never sent again.
        $unclear = $this->picture($issue);
        Http::fake(['*' => Http::response('', 500)]);
        $this->make($unclear);
        $this->assertContains(DB::table('newsletter_pictures')->where('id', $unclear)->value('status'), ['unknown', 'failed']);

        // Without an AI cover there is nothing to match, so the suggestion keeps waiting for the editor.
        $plain = $this->issue(['slug' => 'plain']);
        $this->picture($plain, ['status' => 'waiting']);
        NewsletterPictures::start($plain);
        $this->assertDatabaseHas('newsletter_pictures', ['issue_id' => $plain, 'status' => 'waiting']);
    }

    public function test_everything_keeps_working_before_the_migration_has_run(): void
    {
        $this->settings();
        \Illuminate\Support\Facades\Schema::drop('newsletter_pictures');
        $issue = $this->covered(['body_markdown' => "## Start\n\nText\n\n> [!PICTURE]\n> A scene"]);
        $this->actingAs($this->admin());
        $this->getJson("/pmwayadmin/newsroom/issues/$issue")->assertOk()->assertJsonPath('issue.pictures_available', false);
        $this->postJson("/pmwayadmin/newsroom/issues/$issue/pictures", ['description' => 'Two planners'])->assertStatus(409);
        $this->assertSame(0, NewsletterPictures::limit(NewsletterSettings::defaults()));
        DB::table('newsletter_issues')->where('id', $issue)->update(['status' => 'published', 'published_at' => now()]);
        $this->get('/newsroom/better-sprint-reviews')->assertOk();
    }
}
