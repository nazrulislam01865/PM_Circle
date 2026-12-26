import test from 'node:test';
import assert from 'node:assert/strict';
import { applicationUrl } from '../../resources/js/lib/application-url.ts';

test('the language button posts inside the /home mount, where its route lives', () => {
    globalThis.document = { querySelector: () => ({ content: '/home' }) };
    assert.equal(applicationUrl('/language'), '/home/language');
    assert.equal(applicationUrl('/home/language'), '/home/language');
});
