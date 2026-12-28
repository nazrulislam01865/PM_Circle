<?php

namespace Tests\Feature;

use App\Mail\ContactConfirmationLink;
use App\Mail\ContactSupportMessage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

final class PublicContactTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        config()->set('contact.support_email', 'support-test@example.invalid');
        config()->set('contact.recaptcha.site_key', 'example-public-site-key');
        config()->set('contact.recaptcha.secret_key', 'example-private-secret-key');
        config()->set('transactional-mail.provider', 'laravel');
        config()->set('mail.default', 'array');
        config()->set('cache.default', 'array');
        Cache::flush();
        Mail::fake();

        Http::preventStrayRequests();
    }

    private function validContact(array $overrides = []): array
    {
        return array_replace([
            'name' => 'Test Member',
            'email' => 'visitor@example.invalid',
            'topic' => 'Exam simulator',
            'subject' => 'Exam question support',
            'message' => 'Please help me with this exam question.',
            'recaptcha_token' => 'valid-test-challenge',
            'website' => '',
        ], $overrides);
    }

    public function test_guests_can_open_contact_page_without_authentication(): void
    {
        $this->get(route('contact'))->assertRedirect(route('help-center'));
        $this->get(route('help-center'))->assertOk()
            ->assertSee('example-public-site-key')
            ->assertDontSee('example-private-secret-key');
    }

    public function test_contact_message_requires_validation_and_email_confirmation(): void
    {
        $this->post(route('contact.submit'), ['email' => 'not-an-email'])
            ->assertSessionHasErrors(['name', 'email', 'topic', 'subject', 'message', 'recaptcha_token']);

        Http::assertNothingSent();

        // Success is scoped to this test so rejection/outage tests use only their own mocks.
        Http::fake([
            'https://www.google.com/recaptcha/api/siteverify' => Http::response([
                'success' => true,
                'hostname' => parse_url(route('contact.submit'), PHP_URL_HOST),
            ]),
        ]);

        $this->post(route('contact.submit'), $this->validContact())->assertRedirect(route('help-center'));

        Http::assertSent(function ($request): bool {
            return $request->url() === 'https://www.google.com/recaptcha/api/siteverify'
                && $request['secret'] === 'example-private-secret-key'
                && $request['response'] === 'valid-test-challenge';
        });
        Mail::assertSent(ContactConfirmationLink::class, 1);
        Mail::assertNotSent(ContactSupportMessage::class);
        $this->assertDatabaseCount('verified_guest_support_messages', 0);

        $confirmationUrl = null;
        Mail::assertSent(ContactConfirmationLink::class, function (ContactConfirmationLink $message) use (&$confirmationUrl): bool {
            $confirmationUrl = $message->verificationUrl;
            return true;
        });
        $this->assertNotNull($confirmationUrl);
        $this->get($confirmationUrl)->assertRedirect(route('help-center'));
        Mail::assertSent(ContactSupportMessage::class, 1);
        $this->get($confirmationUrl)->assertRedirect(route('help-center'));
        Mail::assertSent(ContactSupportMessage::class, 1);
        $this->assertDatabaseCount('verified_guest_support_messages', 1);
        $this->assertDatabaseHas('verified_guest_support_messages', ['email' => 'visitor@example.invalid', 'subject' => 'Exam question support']);
        $this->get(route('help-center'))->assertDontSee('visitor@example.invalid');
        $member = \App\Models\User::factory()->create(['status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $this->actingAs($member)->get(route('admin.support.index'))->assertForbidden();
        $this->get(route('contact'))->assertRedirect(route('support.create'));
        $admin = \App\Models\User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $this->actingAs($admin)->get(route('admin.support.index'))->assertInertia(fn ($p) => $p->where('guestMessages.data.0.email', 'visitor@example.invalid'));
    }

    public function test_guest_attachment_is_private_and_downloadable_by_an_admin(): void
    {
        \Illuminate\Support\Facades\Storage::fake('local');
        Mail::fake();
        Http::fake([
            'https://www.google.com/recaptcha/api/siteverify' => Http::response([
                'success' => true,
                'hostname' => parse_url(route('contact.submit'), PHP_URL_HOST),
            ]),
        ]);

        $this->post(route('contact.submit'), [...$this->validContact(), 'attachment' => \Illuminate\Http\UploadedFile::fake()->create('notes.exe', 10)])
            ->assertSessionHasErrors('attachment');
        $this->post(route('contact.submit'), [...$this->validContact(), 'attachment' => \Illuminate\Http\UploadedFile::fake()->create('proof.pdf', 100, 'application/pdf')])
            ->assertRedirect(route('help-center'));

        $url = null;
        Mail::assertSent(ContactConfirmationLink::class, function (ContactConfirmationLink $message) use (&$url): bool {
            $url = $message->verificationUrl;

            return true;
        });
        $this->get($url);
        Mail::assertSent(ContactSupportMessage::class, fn (ContactSupportMessage $message): bool => $message->details['hasAttachment']);

        $id = \Illuminate\Support\Facades\DB::table('verified_guest_support_messages')->value('id');
        $route = route('admin.support.guest-attachment', $id);
        $this->get($route)->assertRedirect();
        $admin = \App\Models\User::factory()->create(['is_admin' => true, 'status' => 'active', 'email_verified_at' => now(), 'onboarding_step' => 3]);
        $this->actingAs($admin)->get($route)->assertOk()->assertDownload('support-attachment.pdf');
    }

    public function test_failed_captcha_does_not_send_contact_confirmation(): void
    {
        Http::fake([
            'https://www.google.com/recaptcha/api/siteverify' => Http::response([
                'success' => false,
                'error-codes' => ['timeout-or-duplicate'],
            ]),
        ]);

        $this->post(route('contact.submit'), $this->validContact())->assertSessionHasErrors('recaptcha_token');
        Mail::assertNotSent(ContactConfirmationLink::class);
        Mail::assertNotSent(ContactSupportMessage::class);
    }

    public function test_captcha_solved_on_another_host_is_not_accepted(): void
    {
        Http::fake([
            'https://www.google.com/recaptcha/api/siteverify' => Http::response([
                'success' => true,
                'hostname' => 'different-site.example',
            ]),
        ]);

        $this->post(route('contact.submit'), $this->validContact())->assertSessionHasErrors('recaptcha_token');
        Mail::assertNotSent(ContactConfirmationLink::class);
    }

    public function test_google_verification_outage_fails_closed(): void
    {
        Http::fake([
            'https://www.google.com/recaptcha/api/siteverify' => Http::response([], 503),
        ]);

        $this->post(route('contact.submit'), $this->validContact())->assertSessionHasErrors('recaptcha_token');
        Mail::assertNotSent(ContactConfirmationLink::class);
    }

    public function test_missing_captcha_configuration_fails_closed(): void
    {
        config()->set('contact.recaptcha.secret_key', null);

        $this->post(route('contact.submit'), $this->validContact())->assertSessionHasErrors('recaptcha_token');
        Http::assertNothingSent();
        Mail::assertNotSent(ContactConfirmationLink::class);
    }

    public function test_contact_confirmation_uses_the_existing_e2a_mail_provider(): void
    {
        config()->set('transactional-mail.provider', 'e2a');
        config()->set('transactional-mail.e2a.api_key', 'integration-test-api-key');
        config()->set('transactional-mail.e2a.sender', 'sender@example.invalid');

        Http::fake([
            'https://www.google.com/recaptcha/api/siteverify' => Http::response([
                'success' => true,
                'hostname' => parse_url(route('contact.submit'), PHP_URL_HOST),
            ]),
            'https://api.e2a.dev/v1/agents/*/messages' => Http::response([
                'status' => 'sent',
            ], 200),
        ]);

        $this->post(route('contact.submit'), $this->validContact())->assertRedirect(route('help-center'));

        Http::assertSent(fn ($request): bool => str_contains($request->url(), '/agents/')
            && str_ends_with($request->url(), '/messages')
            && $request['to'] === ['visitor@example.invalid']
            && is_string($request['html'])
            && $request['html'] !== '');
    }

    public function test_expired_or_tampered_confirmation_does_not_deliver(): void
    {
        $bad = URL::temporarySignedRoute('contact.confirm', now()->addMinutes(10), ['token' => str_repeat('x', 64)]);
        $this->get($bad)->assertRedirect(route('help-center'));
        Mail::assertNotSent(ContactSupportMessage::class);
        $this->get(route('contact.confirm', ['token' => str_repeat('x', 64)]).'?signature=invalid')->assertForbidden();
    }
}
