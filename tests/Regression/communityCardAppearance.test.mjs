import assert from 'node:assert/strict';
import { test } from 'node:test';
import { communityPostByline, formatName } from '../../resources/js/components/community/postAppearance.ts';

test('dashboard and community share the display label for the authored post format', () => {
    assert.equal(formatName('From my project'), 'Experience');
    assert.equal(formatName('I learned'), 'Experience');
    assert.equal(formatName('Ask the community'), 'Question');
    assert.equal(formatName('Poll'), 'Poll');
});

test('card metadata skips the private role for an anonymous post', () => {
    const author = { profile: { role: 'Project lead' } };
    assert.equal(communityPostByline({author, published_at: null}), 'Project lead');
    assert.equal(communityPostByline({author, published_at: null, is_anonymous: true}), 'Identity hidden');
});
