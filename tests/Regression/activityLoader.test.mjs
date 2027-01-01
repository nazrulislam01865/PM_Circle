import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyRequest } from '../../resources/js/lib/activity.ts';

const origin = 'http://localhost';
const kind = (method, url, body = null, pressed = true) => classifyRequest(method, url, body, origin, pressed);
const withFile = new FormData();
withFile.append('image', new File(['x'], 'a.png'));
test('uploads always show a loader, also when nothing was pressed', () => {
    assert.equal(kind('POST', '/posts', withFile, false), 'upload');
    assert.equal(kind('post', '/posts', withFile), 'upload');
    const empty = new FormData(); empty.append('title', 'x'); empty.append('cover', new File([], ''));
    assert.equal(kind('POST', '/posts', empty), 'save');
});
test('saves and deletes show a loader after a press', () => {
    assert.equal(kind('PUT', '/settings/profile'), 'save');
    assert.equal(kind('POST', '/dashboard/resume-assistant'), 'save');
    assert.equal(kind('DELETE', '/posts/4'), 'delete');
    assert.equal(kind('POST', '/dashboard/resume-assistant/export'), 'work');
});
test('reading, background saves, quick taps and other sites stay quiet', () => {
    assert.equal(kind('GET', '/posts'), null);
    assert.equal(kind('PUT', '/exam/1/answers', null, false), null);
    assert.equal(kind('POST', '/posts/4/reactions'), null);
    assert.equal(kind('POST', 'https://example.com/save'), null);
});
test('every page mounts the loader and starts watching', () => {
    const app = readFileSync(new URL('../../resources/js/app.tsx', import.meta.url), 'utf8');
    assert.match(app, /watchActivity\(\);/);
    assert.match(app, /<ActivityLoader \/>/);
});
