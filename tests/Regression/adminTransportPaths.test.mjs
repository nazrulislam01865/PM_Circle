import assert from 'node:assert/strict';
import { test } from 'node:test';

for (const prefix of ['', '/home']) {
    test(`admin navigation and actions resolve to one canonical URL (mount: ${prefix || 'root'})`, async () => {
        globalThis.document = { querySelector: () => ({ content: prefix }) };
        globalThis.window = { location: { origin: 'https://pmwaypoint.test' } };
        try {
            const { applicationUrl, canonicalPath } = await import(`../../resources/js/lib/application-url.ts?admin-route=${encodeURIComponent(prefix)}`);
            for (const [logical, external] of [
                ['/admin', '/pmwayadmin/dashboard'],
                ['/admin?card=1#chart', '/pmwayadmin/dashboard?card=1#chart'],
                ['/admin/login', '/pmwayadmin/login'],
                ['/admin/logout', '/pmwayadmin/logout'],
                ['/admin/newsletter', '/pmwayadmin/newsroom'],
                ['/admin/newsletter/review?issue=2#sources', '/pmwayadmin/newsroom/review?issue=2#sources'],
                ['/admin/learning/ai-courses/12/publish', '/pmwayadmin/learning/ai-courses/12/publish'],
                ['/admin/newsletter-history', '/pmwayadmin/newsletter-history'],
            ]) {
                const url = prefix + external;
                for (const input of [logical, '/home' + logical, external, '/home' + external]) {
                    assert.equal(applicationUrl(input), url);
                }
                assert.equal(canonicalPath(url), logical);
                assert.equal(applicationUrl('https://pmwaypoint.test' + logical), 'https://pmwaypoint.test' + url);
                assert.deepEqual(applicationUrl({ method: 'post', url: logical }), { method: 'post', url });
                assert.deepEqual(applicationUrl({ method: 'post', action: logical }), { method: 'post', action: url });
            }
            assert.equal(applicationUrl('/pmwayadmin'), prefix + '/pmwayadmin/dashboard');
            assert.equal(applicationUrl('/newsroom'), prefix + '/newsroom');
            assert.equal(applicationUrl('/login'), prefix + '/login');
            assert.equal(applicationUrl('/auth/google/callback'), prefix + '/auth/google/callback');
            for (const untouched of [
                '/administer', '/pmwayadministrator', '/images/admin/logo.svg', '/webhooks/payments/bkash',
                'https://other.test/admin', '//other.test/admin', '#admin', '/admin/download?signature=abc',
            ]) assert.equal(applicationUrl(untouched), untouched);
        } finally {
            delete globalThis.document;
            delete globalThis.window;
        }
    });
}
