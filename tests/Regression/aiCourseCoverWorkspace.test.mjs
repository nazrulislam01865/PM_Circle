import assert from 'node:assert/strict';
import test from 'node:test';
import { coverAction, coverBlocksRelease, coverPending, coverReady } from '../../resources/js/components/admin/ai-courses/workspace/cover-state.ts';

const saved = { enabled: true, canGenerate: true, generateUrl: '/home/pmwayadmin/test-cover', required: true, version: 'v1', previewUrl: '/home/pmwayadmin/test-preview' };

test('only an enabled, authorized explicit action can ask the provider for an image', () => {
    for (const [status, expected] of Object.entries({missing: 'generate', queued: null, running: null, ready: 'regenerate', stale: 'regenerate', failed: 'retry', unknown: null})) {
        const cover = {...saved, status};
        assert.equal(coverAction(cover), expected);
        assert.equal(coverAction({...cover, enabled: false}), null);
        assert.equal(coverAction({...cover, canGenerate: false}), null);
        assert.equal(coverAction({...cover, generateUrl: ''}), null);
        assert.equal(coverPending(cover), status === 'queued' || status === 'running');
    }
    assert.equal(coverAction({...saved, status: 'future-provider-state'}), null);
});

test('required covers are ready only when the current version has a preview, not just a previous image', () => {
    for (const status of ['missing', 'queued', 'running', 'unknown', 'failed', 'stale']) {
        assert.equal(coverBlocksRelease({...saved, status}), true);
    }
    assert.equal(coverReady({...saved, status: 'ready'}), true);
    assert.equal(coverBlocksRelease({...saved, status: 'ready'}), false);
    assert.equal(coverBlocksRelease({...saved, status: 'ready', version: null}), true);
    assert.equal(coverBlocksRelease({...saved, status: 'ready', previewUrl: null}), true);
    assert.equal(coverBlocksRelease(undefined), false);
    assert.equal(coverBlocksRelease({...saved, status: 'missing', required: false}), false);
});
