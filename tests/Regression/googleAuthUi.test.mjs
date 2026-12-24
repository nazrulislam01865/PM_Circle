import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL('../../'+file, import.meta.url), 'utf8');

test('Google entry links resolve to the configured application prefix and use native navigation', async () => {
    try {
        for (const prefix of ['', '/home']) {
            globalThis.document = { querySelector: selector => {
                assert.equal(selector, 'meta[name="pm-application-prefix"]');
                return { content: prefix };
            } };
            const { applicationUrl } = await import(`../../resources/js/lib/application-url.ts?google=${prefix || 'root'}`);
            for (const intent of ['login', 'register']) {
                assert.equal(applicationUrl(`/auth/google?intent=${intent}`), `${prefix}/auth/google?intent=${intent}`);
                assert.equal(applicationUrl(`/home/auth/google?intent=${intent}`), `${prefix}/auth/google?intent=${intent}`);
            }
            assert.equal(applicationUrl('/auth/google/link'), `${prefix}/auth/google/link`);
            assert.equal(applicationUrl('https://accounts.google.com/o/oauth2/v2/auth'), 'https://accounts.google.com/o/oauth2/v2/auth');
        }
    } finally { delete globalThis.document; }
    const option = read('resources/js/components/onboarding/GoogleAuthOption.tsx');
    assert.match(option, /if \(enabled !== true\) return null/);
    assert.match(option, /<SignupButton variant="outline" type="button"[^>]*disabled=\{disabled\}/);
    assert.match(option, /window\.location\.assign\(applicationUrl\(`\/auth\/google\?intent=\$\{intent\}`\)\)/);
    assert.match(option, /'Sign in with Google' : 'Sign up with Google'/);
    assert.doesNotMatch(option, /useForm|router\.|<Link\b|fetch\(|<script/);
});

test('email/password, OTP and email-registration flows retain their existing controls', () => {
    const login = read('resources/js/pages/auth/login.tsx');
    const register = read('resources/js/pages/auth/RegisterStep1.tsx');
    const profile = read('resources/js/pages/auth/RegisterStep2.tsx');
    assert.match(login, /googleAuthEnabled = false/);
    assert.match(login, /challenge \? <form[\s\S]*?<GoogleAuthOption enabled=\{googleAuthEnabled\} intent="login" disabled=\{blocked\}/);
    assert.match(login, /verification\.post\(applicationUrl\('\/login\/verify-code'\)/);
    assert.match(login, /form\.post\(applicationUrl\('\/login'\)/);
    assert.match(register, /googleAuthEnabled = false/);
    assert.match(register, /!codeSent && !verified && <GoogleAuthOption enabled=\{googleAuthEnabled\} intent="register" disabled=\{busy \|\| form.processing\}/);
    assert.match(register, /form\.post\(applicationUrl\('\/join\/email'\)/);
    assert.match(profile, /googleSignup = false/);
    assert.match(profile, /isGuest && !googleSignup && !meetsPasswordRequirements/);
    assert.match(profile, /isGuest && !googleSignup && <section className="signup-password-section"/);
    assert.match(profile, /if \(isGuest && !form\.data\.legal_acceptance\)/);
    assert.match(profile, /isGuest && <div className="signup-legal"/);
    assert.match(profile, /form\.post\(applicationUrl\('\/join\/step\/2'\)\)/);
    assert.match(login, /googleAuthError && <div[^>]*role="alert"/);
    assert.match(register, /googleAuthError && <p[^>]*role="alert"/);
});

test('owner connect is a genuine native CSRF-protected POST, never a frontend association or email merge', () => {
    const security = read('resources/js/pages/settings/security.tsx');
    assert.match(security, /props\.googleAccountLinked \? <p role="status">Google account connected/);
    assert.match(security, /props\.googleAuthEnabled && props\.googleLinkCsrfToken \? \(/);
    assert.match(security, /<form method="post" action=\{applicationUrl\('\/auth\/google\/link'\)\}/);
    assert.match(security, /<input type="hidden" name="_token" value=\{props\.googleLinkCsrfToken\}/);
    assert.match(security, /<Button type="submit" variant="outline"><GoogleMark\/> Connect Google account<\/Button>/);
    assert.match(security, /props\.googleAuthError && <p role="alert"/);
    assert.match(security, /props\.googleAuthStatus && <p role="status"/);
});
