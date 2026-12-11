// Run with Node >=22.16: node --experimental-strip-types scripts/launch/verify-application-url.mjs
import assert from 'node:assert/strict';

const origin = 'https://pmwaypoint.com';
globalThis.window = { location: { origin } };
let prefix = '/home';
globalThis.document = { querySelector: () => ({ content: prefix }) };
const moduleUrl = new URL('../../resources/js/lib/application-url.ts', import.meta.url);
const launch = await import(`${moduleUrl.href}?mode=launch`);
for (const [input, expected] of [
    ['/', '/home'], ['/home/', '/home'], ['/login', '/home/login'],
    ['/home/login', '/home/login'], ['/community?tab=all#posts', '/home/community?tab=all#posts'],
    ['/api/auth/login-code', '/home/api/auth/login-code'], ['/admin/coming-soon', '/home/admin/coming-soon'],
    ['/learning/editor-media/1/public/example.webp', '/home/learning/editor-media/1/public/example.webp'],
    ['/posts/5/media/photo.jpg?size=320', '/home/posts/5/media/photo.jpg?size=320'],
    ['/home?view=community', '/home/?view=community'], ['/storage/image.webp', '/storage/image.webp'],
    ['/images/logo.webp', '/images/logo.webp'], ['/build/assets/app.js', '/build/assets/app.js'],
    ['/coming-soon/subscribe', '/coming-soon/subscribe'], ['/broadcasting/auth', '/broadcasting/auth'],
    ['/webhooks/payments/bkash', '/webhooks/payments/bkash'], ['/.well-known/passkey-endpoints', '/.well-known/passkey-endpoints'],
    ['https://other.example/login', 'https://other.example/login'], ['//other.example/login', '//other.example/login'],
    ['#notify', '#notify'], ['mailto:test@example.com', 'mailto:test@example.com'],
    ['https://pmwaypoint.com/members/1', 'https://pmwaypoint.com/home/members/1'],
    ['https://pmwaypoint.com/contact/confirm/token?signature=abc', 'https://pmwaypoint.com/contact/confirm/token?signature=abc'],
    ['/contact/confirm/token?signature=abc', '/contact/confirm/token?signature=abc'],
    ['/unknown', '/unknown'],
]) assert.equal(launch.applicationUrl(input), expected, input);
assert.deepEqual(launch.applicationUrl({ url: '/login', method: 'post' }), { url: '/home/login', method: 'post' });
assert.deepEqual(launch.applicationUrl({ action: '/register', method: 'post' }), { action: '/home/register', method: 'post' });
assert.equal(launch.applicationUrl(new URL(`${origin}/settings/account`)).href, `${origin}/home/settings/account`);
assert.equal(launch.canonicalPath('/home'), '/');
assert.equal(launch.canonicalPath('/home/learning?tab=one'), '/learning?tab=one');
assert.equal(launch.canonicalPath('/homepage'), '/homepage');
assert.equal(launch.applicationUrl(null), null);
prefix = '';
const normal = await import(`${moduleUrl.href}?mode=normal`);
for (const [input, expected] of [['/', '/'], ['/home', '/'], ['/home/login', '/login'], ['/login', '/login'], ['/storage/file', '/storage/file'], ['/home/learning?x=1', '/learning?x=1']]) {
    assert.equal(normal.applicationUrl(input), expected, input);
}
console.log('Application URL checks passed in launch and normal modes.');
