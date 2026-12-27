<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Http\Client\ConnectionException;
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
    public const PEOPLE_URL = 'https://people.googleapis.com/v1/people/me';
    public const BIRTHDAY_SCOPE = 'https://www.googleapis.com/auth/user.birthday.read';
    public const GENDER_SCOPE = 'https://www.googleapis.com/auth/user.gender.read';
    public const FLOW = 'google_auth_flow';
    public const SIGNUP = 'google_signup_identity';
    public const SKIP_PERSONAL_ONCE = 'google_signup_skip_personal_once';
    public const FLOW_TTL = 600;
    public const SIGNUP_TTL = 1800;

    public static function enabled(): bool
    {
        return config('google-auth.enabled') === true
            && self::credential('client_id') !== '' && self::credential('client_secret') !== ''
            && self::resolvedCallbackUrl() !== null;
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

    /** An explicit callback must be the real application route, never an arbitrary redirect.
     * Google compares the URI byte-for-byte, including a terminal slash. */
    private static function resolvedCallbackUrl(): ?string
    {
        $origin = self::origin();
        if ($origin === null) return null;

        $canonical = $origin.route('google.callback', [], false);
        $configured = config('google-auth.redirect_uri');
        if ($configured === null || $configured === '') return $canonical;
        if (! is_string($configured)) return null;

        $configured = trim($configured);
        return in_array($configured, [$canonical, $canonical.'/'], true) ? $configured : null;
    }

    public static function callbackUrl(): string
    {
        return self::resolvedCallbackUrl() ?? throw new RuntimeException('OAuth unavailable.');
    }

    public static function random(): string
    {
        return self::base64Url(random_bytes(32));
    }

    private static function base64Url(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }

    public static function authorizationUrl(string $state, string $verifier, bool $importPersonal = false): string
    {
        $scope = 'openid email profile';
        if ($importPersonal && self::personalImportEnabled()) $scope .= ' '.self::BIRTHDAY_SCOPE.' '.self::GENDER_SCOPE;
        return self::AUTHORIZATION_URL.'?'.http_build_query([
            'client_id' => self::credential('client_id'),
            'redirect_uri' => self::callbackUrl(),
            'response_type' => 'code', 'scope' => $scope,
            'state' => $state, 'code_challenge' => self::base64Url(hash('sha256', $verifier, true)),
            'code_challenge_method' => 'S256', 'prompt' => 'select_account',
        ], '', '&', PHP_QUERY_RFC3986);
    }

    public static function personalImportEnabled(): bool
    {
        return config('google-auth.signup_personal_import') === true;
    }

    /** @return array{subject:string,email:string,authoritative:bool,first_name:string,last_name:string,gender?:string,date_of_birth?:string} */
    public static function identity(string $code, string $verifier, bool $importPersonal = false): array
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
        // Google's token endpoint identifies the scopes actually granted; never
        // assume that the optional birthday or gender permission was accepted.
        $granted = $response->json('scope');
        $scopes = is_string($granted) ? preg_split('/\s+/', trim($granted), -1, PREG_SPLIT_NO_EMPTY) : [];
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

        $names = self::signupNames($response->json('given_name'), $response->json('family_name'), $response->json('name'));
        $personal = [];
        if ($importPersonal && self::personalImportEnabled() && $authoritative
            && (in_array(self::GENDER_SCOPE, $scopes, true) || in_array(self::BIRTHDAY_SCOPE, $scopes, true))
            // Only a genuinely new signup needs additional profile data.
            && ! User::query()->where('google_subject', $subject)->orWhereRaw('lower(email) = ?', [$email])->exists()) {
            $personal = self::signupPersonal($token, $scopes);
        }
        return ['subject' => $subject, 'email' => $email, 'authoritative' => $authoritative, ...$names, ...$personal];
    }

    /**
     * Optional signup enrichment only. A denied scope, missing/partial date,
     * unsupported gender or People API failure must never block registration.
     * Do not persist access tokens or raw provider profiles.
     */
    private static function signupPersonal(string $token, array $scopes): array
    {
        $fields = [];
        if (in_array(self::GENDER_SCOPE, $scopes, true)) $fields[] = 'genders';
        if (in_array(self::BIRTHDAY_SCOPE, $scopes, true)) $fields[] = 'birthdays';
        if ($fields === []) return [];

        try {
            $response = Http::acceptJson()->withToken($token)->connectTimeout(2)->timeout(5)
                ->withOptions(['allow_redirects' => false])->get(self::PEOPLE_URL, [
                    'personFields' => implode(',', $fields),
                    'sources' => 'READ_SOURCE_TYPE_PROFILE',
                ]);
        } catch (ConnectionException) {
            return [];
        }
        if (! $response->successful()) return [];

        $personal = [];
        if (in_array('genders', $fields, true)) {
            $gender = self::primaryProfileValue($response->json('genders'));
            $value = $gender['value'] ?? null;
            if ($value === 'male' || $value === 'female') $personal['gender'] = ucfirst($value);
        }
        if (in_array('birthdays', $fields, true)) {
            $birthday = self::primaryProfileValue($response->json('birthdays'));
            $date = $birthday['date'] ?? null;
            if (is_array($date) && is_int($date['year'] ?? null) && is_int($date['month'] ?? null)
                && is_int($date['day'] ?? null) && $date['year'] >= 1900
                && checkdate($date['month'], $date['day'], $date['year'])) {
                $formatted = sprintf('%04d-%02d-%02d', $date['year'], $date['month'], $date['day']);
                if ($date['year'] <= (int) now()->format('Y') && $formatted <= now()->toDateString()) {
                    $personal['date_of_birth'] = $formatted;
                }
            }
        }
        return $personal;
    }

    /** Prefer the profile's declared primary value; reject ambiguous lists. */
    private static function primaryProfileValue(mixed $values): ?array
    {
        if (! is_array($values) || ! array_is_list($values) || $values === []) return null;
        if (count($values) === 1) return is_array($values[0]) ? $values[0] : null;
        $primary = array_values(array_filter($values, fn ($value) => is_array($value)
            && (($value['metadata']['primary'] ?? false) === true)));
        return count($primary) === 1 ? $primary[0] : null;
    }

    /** Optional editable suggestions, not identity proof or automatic local profile updates. */
    private static function signupNames(mixed $given, mixed $family, mixed $display): array
    {
        $first = self::cleanName($given);
        $last = self::cleanName($family);
        $full = self::cleanName($display, 201);
        if ($first === '' && $last === '' && $full !== '') {
            // Some accounts supply only a display name; keep a one-word name and
            // leave a missing surname empty rather than inventing one.
            $parts = preg_split('/\s+/u', $full, 2);
            $first = self::cleanName($parts[0] ?? null);
            $last = self::cleanName($parts[1] ?? null);
        } elseif ($first !== '' && $last === '' && str_starts_with($full, $first.' ')) {
            $last = self::cleanName(substr($full, strlen($first) + 1));
        } elseif ($first === '' && $last !== '' && str_ends_with($full, ' '.$last)) {
            $first = self::cleanName(substr($full, 0, -strlen($last) - 1));
        }

        return ['first_name' => $first, 'last_name' => $last];
    }

    private static function cleanName(mixed $value, int $max = 100): string
    {
        if (! is_string($value) || strlen($value) > 4096) return '';
        $name = trim(preg_replace('/[\p{Cc}\s]+/u', ' ', $value) ?? '');
        // The existing registration fields allow at most 100 Unicode characters each.
        return mb_strlen($name) <= $max && ! str_contains($name, '<') && ! str_contains($name, '>') ? $name : '';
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
