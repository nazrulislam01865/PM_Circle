<?php

namespace Tests\Feature\Auth;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class SignupMobileVerificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_mobile_step_requires_verified_email_and_actual_provider_approval(): void
    {
        $this->withoutVite();
        config(['pmwaypoint.signup_mobile_verification' => true, 'pmwaypoint.twilio_verify' => [
            'account_sid' => 'AC'.str_repeat('a', 32), 'auth_token' => 'test-token', 'service_sid' => 'VA'.str_repeat('b', 32),
        ]]);
        Http::fake([
            'https://verify.twilio.com/*/Verifications' => Http::response(['sid' => 'VE'.str_repeat('c', 32), 'status' => 'pending']),
            'https://verify.twilio.com/*/VerificationCheck' => Http::sequence()->push(['status' => 'pending'])->push(['status' => 'approved', 'to' => '+8801712345678']),
        ]);
        $this->postJson('/api/auth/mobile-code', ['phone' => '+8801712345678'])->assertForbidden();
        $email = 'signup@example.test';
        $verified = ['email' => $email, 'expires_at' => time() + 1800];
        $this->withSession(['signup_verified_email' => $verified])->post('/join/email', ['email' => $email])->assertRedirect(route('join.mobile'));
        $this->get('/join/step/2')->assertRedirect(route('join.mobile'));
        $this->post('/join/step/2', ['name' => 'Not verified'])->assertForbidden();
        $this->postJson('/api/auth/mobile-code', ['phone' => '+14155552671'])->assertUnprocessable()->assertJsonValidationErrors('phone');
        Http::assertNothingSent();
        $this->postJson('/api/auth/mobile-code', ['phone' => '+8801712345678'])->assertOk();
        $this->postJson('/api/auth/mobile-code/verify', ['code' => '100000'])->assertUnprocessable();
        $this->postJson('/api/auth/mobile-code/verify', ['code' => '100001'])->assertOk()->assertJson(['verified' => true]);
        $this->get('/join/step/2')->assertInertia(fn (Assert $page) => $page->component('auth/RegisterStep2')->where('mobileRequired', true));
        $this->assertGuest();
    }
}
