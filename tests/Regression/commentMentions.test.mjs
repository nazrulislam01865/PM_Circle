import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { commentMentionAt, insertCommentMention, replyMention, updateCommentMentions, mentionPayload, mentionParts } from '../../resources/js/components/community/commentMentions.ts';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('reply starts with the actual selected author, including multi-word names', () => {
    assert.equal(replyMention('Nazrul Islam'), '@Nazrul Islam ');
    assert.equal(replyMention('  Amina Rahman  '), '@Amina Rahman ');
    assert.equal(replyMention(undefined), '');
});

test('new @ starts an empty lookup and queries follow the caret', () => {
    assert.deepEqual(commentMentionAt('@', 1), { start: 0, end: 1, query: '' });
    assert.deepEqual(commentMentionAt('Thanks @Naz', 11), { start: 7, end: 11, query: 'Naz' });
});

test('multi-word and Unicode search continues an active mention', () => {
    const previous = commentMentionAt('@নাজরুল', '@নাজরুল'.length);
    const body = '@নাজরুল ইসলাম';
    assert.deepEqual(commentMentionAt(body, body.length, previous), { start: 0, end: body.length, query: 'নাজরুল ইসলাম' });
});

test('emails, finished mentions, newlines and oversized queries do not open lookup', () => {
    for (const body of ['mail@example.com', '@Nazrul Islam ', '@' + 'a'.repeat(81)]) {
        assert.equal(commentMentionAt(body, body.length), null);
    }
    assert.equal(commentMentionAt('@Naz\nhello', 10, { start: 0, end: 4, query: 'Naz' }), null);
});

test('selecting a member replaces the active query without changing earlier text or the suffix', () => {
    const body = '@Nazrul Islam Thanks @Ami for this';
    const caret = body.indexOf(' for');
    const result = insertCommentMention(body, commentMentionAt(body, caret), 'Amina Rahman');
    assert.equal(result.body, '@Nazrul Islam Thanks @Amina Rahman for this');
    assert.equal(result.caret, '@Nazrul Islam Thanks @Amina Rahman '.length);
});

test('composer uses only the shared protected lookup and cancels outdated requests', () => {
    const composer = read('resources/js/components/community/CommentComposer.tsx');
    assert.match(composer, /replyMention\(replyToName\)/);
    assert.match(composer, /setSelectionRange\(end, end\)/);
    assert.doesNotMatch(composer, /pm-comment-reply-context/);
    assert.match(composer, /aria-label="Cancel reply"/);
    assert.match(composer, /if \(!allowMentions \|\| !mention \|\| !viewer \|\| !canInteract \|\| busy\) return/);
    assert.match(composer, /\/members\/mention-suggestions\?q=/);
    assert.match(composer, /250\)/);
    assert.match(composer, /request\.abort\(\)/);
    assert.match(composer, /suggestions\?\.match === mention/);
    assert.match(composer, /event\.nativeEvent\.isComposing/);
    assert.match(composer, /submission_key/);
    assert.match(composer, /onSubmitText\(\[body\.trim\(\), image\]\.filter\(Boolean\)\.join\('\\n'\), mentionPayload/);
    for (const path of ['resources/js/components/community/InlinePostComments.tsx', 'resources/js/components/community/CommunityComment.tsx', 'resources/js/pages/scenarios/Show.tsx']) {
        assert.match(read(path), /replyToName=/);
    }
});


test('verified identity survives typing and shifting but not edits within the selected name', () => {
    const tag = { id: 7, start: 0, label: '@Amina Rahman' };
    assert.deepEqual(updateCommentMentions('@Amina Rahman ', '@Amina Rahman thanks', [tag]), [tag]);
    assert.deepEqual(updateCommentMentions('@Amina Rahman ', 'Hi @Amina Rahman ', [tag]), [{ ...tag, start: 3 }]);
    assert.deepEqual(updateCommentMentions('@Amina Rahman ', '@Amina R ', [tag]), []);
    assert.deepEqual(updateCommentMentions('@Amina Rahman ', '@Amina RahmanX ', [tag]), []);
    assert.deepEqual(updateCommentMentions('@Amina Rahman ', '', [tag]), []);
});
test('UTF-16 offsets and trimming match persisted body, styling only verified ranges', () => {
    const tag = { id: 4, start: 5, label: '@Amina' };
    assert.deepEqual(mentionPayload('  😀 @Amina ', [tag]), [{ id: 4, start: 3 }]);
    assert.deepEqual(mentionParts('😀 @Amina hi', [{ ...tag, start: 3 }]), [
        { text: '😀 ', mention: false }, { text: '@Amina', mention: true }, { text: ' hi', mention: false },
    ]);
    assert.deepEqual(mentionParts('@Amina', []), [{ text: '@Amina', mention: false }]);
});
