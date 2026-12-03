<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Support\Onboarding\MobileVerification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;
use Throwable;

/** Twilio Verify owns the SMS code, expiry and verification; never simulate delivery. */
final class MobileVerificationController extends Controller
{
    private function email(Request $request): string
    {
        abort_unless(MobileVerification::required(), 404);
        $pending = $request->session()->get('signup_pending_email');
        $verified = $request->session()->get('signup_verified_email');
        abort_unless(is_array($pending) && is_array($verified) && ($pending['email'] ?? null) === ($verified['email'] ?? null)
            && ($pending['expires_at'] ?? 0) > time() && ($verified['expires_at'] ?? 0) > time(), 403, 'Verify your email again.');
        return $pending['email'];
    }

    private function provider(string $operation, array $data): array
    {
        $account = config('pmwaypoint.twilio_verify.account_sid');
        $token = config('pmwaypoint.twilio_verify.auth_token');
        $service = config('pmwaypoint.twilio_verify.service_sid');
        abort_unless(is_string($account) && preg_match('/^AC[a-f0-9]{32}$/i', $account) && is_string($service) && preg_match('/^VA[a-f0-9]{32}$/i', $service) && is_string($token) && $token !== '', 503, 'Mobile verification is not configured. Please contact support.');
        try {
            $response = Http::asForm()->withBasicAuth($account, $token)->timeout(10)
                ->post('https://verify.twilio.com/v2/Services/'.$service.'/'.$operation, $data);
            if ($response->successful()) return $response->json();
            if ($operation === 'VerificationCheck' && in_array($response->status(), [400, 404, 429], true)) return [];
        } catch (Throwable) {
            // Never expose provider credentials, phone numbers or codes in errors.
        }
        abort(503, 'Mobile verification is temporarily unavailable. Please try again.');
    }

    public function send(Request $request): JsonResponse
    {
        $email = $this->email($request);
        $data = $request->validate(['phone' => ['required', 'string', 'regex:/^\+8801[3-9][0-9]{8}$/D']], ['phone.regex' => 'Enter a valid Bangladesh mobile number.']);
        $phone = $data['phone'];
        $challenge = $request->session()->get('signup_mobile_challenge');
        if (is_array($challenge) && ($challenge['sent_at'] ?? 0) > time() - 60) abort(429, 'Please wait before requesting another code.');
        $key = 'signup-mobile:'.hash('sha256', $phone);
        if (RateLimiter::tooManyAttempts($key, 3)) abort(429, 'Too many codes requested. Please try again later.');
        RateLimiter::hit($key, 600);
        $result = $this->provider('Verifications', ['To' => $phone, 'Channel' => 'sms']);
        abort_unless(($result['status'] ?? null) === 'pending' && is_string($result['sid'] ?? null), 503, 'Unable to send verification code.');
        $request->session()->forget('signup_verified_mobile');
        $request->session()->put('signup_mobile_challenge', ['email' => $email, 'phone' => $phone, 'sid' => $result['sid'], 'sent_at' => time(), 'expires_at' => time() + 600, 'attempts' => 0]);
        return response()->json(['message' => 'Verification code sent.', 'expires_in' => 600, 'resend_in' => 60]);
    }

    public function verify(Request $request): JsonResponse
    {
        $email = $this->email($request);
        $data = $request->validate(['code' => ['required', 'string', 'regex:/^[0-9]{6}$/']]);
        $challenge = $request->session()->get('signup_mobile_challenge');
        if (! is_array($challenge) || $challenge['email'] !== $email || $challenge['expires_at'] <= time() || $challenge['attempts'] >= 5) {
            throw ValidationException::withMessages(['code' => 'Your code has expired or the attempt limit was reached. Request a new code.']);
        }
        $challenge['attempts']++;
        $request->session()->put('signup_mobile_challenge', $challenge);
        $result = $this->provider('VerificationCheck', ['VerificationSid' => $challenge['sid'], 'Code' => $data['code']]);
        if (($result['status'] ?? null) !== 'approved' || ($result['to'] ?? null) !== $challenge['phone']) {
            throw ValidationException::withMessages(['code' => 'Incorrect or expired verification code.']);
        }
        $request->session()->forget('signup_mobile_challenge');
        $request->session()->put('signup_verified_mobile', ['email' => $email, 'phone' => $challenge['phone'], 'expires_at' => time() + 1800]);
        return response()->json(['verified' => true]);
    }
}
