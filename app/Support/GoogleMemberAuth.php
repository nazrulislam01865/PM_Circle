<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/** Use the fixed Google UserInfo resource with a token exchanged server-side
 * for our PKCE authorization code; no browser-supplied ID token is trusted. */
final class GoogleMemberAuth
{
    public const AUTHORIZATION_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
    public const TOKEN_URL = 'https://oauth2.googleapis.com/token';
    public const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
    public const FLOW = 'google_auth_flow';
    public const SIGNUP = 'google_signup_identity';
    public const FLOW_TTL = 600;
    public const SIGNUP_TTL = 1800;

    public static function enabled(): bool
    {
        return config('google-auth.enabled') === true
            && self::credential('client_id') !== '' && self::credential('client_secret') !== ''
            && self::origin() !== null;
    }

    private static function credential(string $key): string
    {
        $value = config('google-auth.'.$key);
        return is_string($value) ? trim($value) : '';
    }

    /** Never construct an OAuth redirect URI from an untrusted HTTP Host. */
    private static function origin(): ?string
    {
        $url = parse_url((string) config('app.url'));
        if (! is_array($url) || empty($url['host']) || isset($url['user']) || isset($url['pass'])
            || isset($url['query']) || isset($url['fragment'])
            || ! in_array($url['path'] ?? '', ['', '/'], true)) return null;
        $scheme = $url['scheme'] ?? '';
        if ($scheme !== 'https' && ! ($scheme === 'http' && app()->environment(['local', 'testing']))) return null;
        return $scheme.'://'.$url['host'].(isset($url['port']) ? ':'.$url['port'] : '');
    }

    public static function callbackUrl(): string
    {
        return (self::origin() ?? throw new RuntimeException('OAuth unavailable.')).route('google.callback', [], false);
    }

    public static function random(): string
    {
        return self::base64Url(random_bytes(32));
    }

    private static function base64Url(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }

    public static function authorizationUrl(string $state, string $verifier): string
    {
        return self::AUTHORIZATION_URL.'?'.http_build_query([
            'client_id' => self::credential('client_id'),
            'redirect_uri' => self::callbackUrl(),
            'response_type' => 'code', 'scope' => 'openid email profile',
            'state' => $state, 'code_challenge' => self::base64Url(hash('sha256', $verifier, true)),
            'code_challenge_method' => 'S256', 'prompt' => 'select_account',
        ], '', '&', PHP_QUERY_RFC3986);
    }

    /** @return array{subject:string,email:string,authoritative:bool} */
    public static function identity(string $code, string $verifier): array
    {
        $response = Http::asForm()->acceptJson()->connectTimeout(5)->timeout(12)
            ->withOptions(['allow_redirects' => false])->post(self::TOKEN_URL, [
                'grant_type' => 'authorization_code', 'code' => $code,
                'client_id' => self::credential('client_id'), 'client_secret' => self::credential('client_secret'),
                'redirect_uri' => self::callbackUrl(), 'code_verifier' => $verifier,
            ]);
        $token = $response->json('access_token');
        if (! $response->successful() || ! is_string($token) || $token === '' || strlen($token) > 8192
            || ! is_string($response->json('token_type')) || strtolower($response->json('token_type')) !== 'bearer') {
            throw new RuntimeException('OAuth unavailable.');
        }
        $response = Http::acceptJson()->withToken($token)->connectTimeout(5)->timeout(12)
            ->withOptions(['allow_redirects' => false])->get(self::USERINFO_URL);
        $subject = $response->json('sub');
        $email = $response->json('email');
        if (! $response->successful() || $response->json('email_verified') !== true
            || ! is_string($subject) || ! preg_match('/^[A-Za-z0-9._-]{1,255}$/D', $subject)
            || ! is_string($email) || strlen($email) > 255 || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new RuntimeException('OAuth identity unavailable.');
        }
        $email = strtolower(trim($email));
        $domain = substr(strrchr($email, '@'), 1);
        $hostedDomain = $response->json('hd');
        // Only Gmail or Google's verified managed Workspace domain establishes
        // authoritative mailbox ownership for a new platform account.
        $authoritative = in_array($domain, ['gmail.com', 'googlemail.com'], true)
            || (is_string($hostedDomain) && strtolower($hostedDomain) === $domain);

        return ['subject' => $subject, 'email' => $email, 'authoritative' => $authoritative];
    }

    public static function eligible(?User $user): bool
    {
        return $user !== null && $user->is_admin === false && $user->admin_role_id === null
            && $user->status === 'active' && $user->email_verified_at !== null;
    }

    public static function recentlyConfirmedPassword(Request $request): bool
    {
        $confirmed = $request->session()->get('auth.password_confirmed_at');
        return is_numeric($confirmed) && (int) $confirmed <= time()
            && time() - (int) $confirmed <= (int) config('auth.password_timeout', 10800);
    }

    public static function passwordFingerprint(User $user): string
    {
        return hash_hmac('sha256', $user->password, (string) config('app.key'));
    }

    /** A server-created, bounded proof agrees with the current pending AND
     * verified email in the existing registration flow. */
    public static function pendingSignup(Request $request, ?string $expectedEmail = null): ?array
    {
        $proof = $request->session()->get(self::SIGNUP);
        $pending = $request->session()->get('signup_pending_email');
        $verified = $request->session()->get('signup_verified_email');
        if (! self::enabled() || ! is_array($proof) || ! is_array($pending) || ! is_array($verified)
            || ($proof['expires_at'] ?? 0) <= time() || ($pending['expires_at'] ?? 0) <= time()
            || ($verified['expires_at'] ?? 0) <= time() || ! is_string($proof['subject'] ?? null)
            || ! is_string($proof['email'] ?? null) || ($verified['source'] ?? null) !== 'google' || ($pending['email'] ?? null) !== $proof['email']
            || ($verified['email'] ?? null) !== $proof['email']
            || ($expectedEmail !== null && $expectedEmail !== $proof['email'])) return null;
        return $proof;
    }
}
