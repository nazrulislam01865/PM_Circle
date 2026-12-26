<?php

namespace Tests\Feature\Security;

use App\Domain\Newsletter\Services\NewsletterArticleSanitizer;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class ReleaseControlEvidenceTest extends TestCase
{
    use RefreshDatabase;

    public function test_member_cannot_open_admin_dashboard_audit_log_or_change_ai_settings(): void
    {
        $this->withoutVite();
        $this->actingAs(User::factory()->create(['is_admin'=>false,'status'=>'active','onboarding_step'=>3]));
        $this->getJson(route('admin.dashboard'))->assertForbidden();
        $this->getJson(route('admin.audit-log.index'))->assertForbidden();
        $this->putJson('/pmwayadmin/ai/workspace/assistant-settings/course-assistant', [])->assertForbidden();
    }

    public function test_untrusted_origins_cannot_read_credentialed_api_responses(): void
    {
        $response = $this->call('OPTIONS', '/api/pm-security-check', [], [], [], [
            'HTTP_ORIGIN' => 'https://unapproved.example.test',
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST',
        ]);
        $response->assertHeaderMissing('Access-Control-Allow-Origin');
        $response->assertHeaderMissing('Access-Control-Allow-Credentials');
    }

    public function test_member_post_without_csrf_token_is_rejected_before_validation(): void
    {
        $this->withoutVite();
        // Keep the real application CSRF policy: only disable PHPUnit's automatic bypass.
        $this->app->bind(PreventRequestForgery::class, fn ($app) => new class($app, $app['encrypter']) extends PreventRequestForgery {
            protected function runningUnitTests() { return false; }
        });
        $this->actingAs(User::factory()->create(['is_admin'=>false,'status'=>'active','onboarding_step'=>3]));
        $this->postJson('/posts', ['body'=>'ordinary untrusted request'], ['Origin'=>'https://unapproved.example.test'])
            ->assertStatus(419);
    }

    public function test_newsletter_safe_formatting_remains_but_active_markup_is_not_published(): void
    {
        $value = NewsletterArticleSanitizer::clean('<p>A &amp; B &lt;script&gt;</p><script>inactive sample</script><input type="text"/><a href="https://example.org/news">Reference</a>');
        $this->assertStringContainsString('A &amp; B &lt;script&gt;', $value);
        $this->assertStringNotContainsString('inactive sample', $value);
        $this->assertStringContainsString('type="checkbox"', $value);
        $this->assertStringContainsString('disabled', $value);
        $this->assertStringContainsString('https://example.org/news', $value);
    }
}
