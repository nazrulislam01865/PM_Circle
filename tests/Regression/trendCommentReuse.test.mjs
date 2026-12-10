import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const trend = read('resources/js/pages/trends/Show.tsx');
const post = read('resources/js/pages/community/PostShow.tsx');
const entry = read('resources/js/components/community/CommentThreadEntry.tsx');
const community = read('resources/js/components/community/CommunityComment.tsx');
const css = read('resources/css/pm-trends-detail.css');

test('Trends and community detail reuse the same heading, composer and comment presentation', () => {
    for (const page of [trend, post]) {
        assert.match(page, /<CommentThreadHeading count=/);
        assert.match(page, /<CommentComposer/);
    }
    assert.match(trend, /<CommentThreadEntry key=\{comment.id\}/);
    assert.match(community, /<CommentThreadEntry id=/);
    assert.match(entry, /pm-thread-portrait/);
    assert.match(entry, /pm-thread-body/);
    assert.match(entry, /pm-thread-author/);
    assert.match(entry, /<CommentMentionText body=\{body\}/);
    assert.doesNotMatch(trend + css, /pm-report-comment-(?:stack|card|meta|author|body)|pm-report-comments-head/);
});

test('browser-local report comments never invoke community post mutation endpoints', () => {
    assert.match(trend, /if \(!currentUser\) return/);
    assert.match(trend, /onSubmitText=\{submitComment\}/);
    assert.match(trend, /window.localStorage.setItem\(commentsKey\(slug\)/);
    assert.match(trend, /maxLength=\{2000\}/);
    assert.match(trend, /Log in to comment/);
    assert.doesNotMatch(trend + entry, /\/posts\/|<CommentEngagementActions|<ContentActionMenu|fetch\(/);
});

test('existing post actions, verified author links, attachments and reply branch remain wired', () => {
    assert.match(community, /authorHref=\{authorHref\}/);
    assert.match(community, /menu=\{canInteract && <ContentActionMenu/);
    assert.match(community, /<CommentEngagementActions postId=\{postId\}/);
    assert.match(community, /<CommunityResponsiveImage/);
    assert.match(community, /<CommentComposer postId=\{postId\} parentId=\{parentId\}/);
    assert.match(community, /branch=\{!nested/);
    assert.match(entry, /\{tombstone \? <p>Comment deleted<\/p> :/);
    assert.match(entry, /\{branch\}/);
    assert.match(entry, /<PostAuthorLink href=\{authorHref\}/);
});
