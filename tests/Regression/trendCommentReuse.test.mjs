import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const trend = read('resources/js/pages/trends/Show.tsx');
const post = read('resources/js/pages/community/PostShow.tsx');
const entry = read('resources/js/components/community/CommentThreadEntry.tsx');
const community = read('resources/js/components/community/CommunityComment.tsx');
const css = read('resources/css/pm-trends-detail.css');

test('Insights and community reuse the comment presentation', () => {
    const discussion=read('resources/js/components/trends/InsightDiscussion.tsx');
    assert.match(trend, /<InsightDiscussion/);
    assert.match(post, /<CommentThreadHeading count=/);
    assert.match(post, /<CommentComposer/);
    assert.match(discussion, /<CommentThreadEntry/);
    assert.match(community, /<CommentThreadEntry id=/);
    assert.match(entry, /pm-thread-portrait/);
    assert.match(entry, /pm-thread-body/);
    assert.match(entry, /pm-thread-author/);
    assert.match(entry, /<CommentMentionText body=\{body\}/);
});
test('Insights uses article-specific persistent endpoints rather than community post endpoints', () => {
    const discussion=read('resources/js/components/trends/InsightDiscussion.tsx');
    assert.match(discussion, /insightRequest/);
    assert.match(discussion, /request_key/);
    assert.match(discussion, /maxLength=\{2000\}/);
    assert.match(discussion, /Log in to comment/);
    assert.doesNotMatch(discussion, /localStorage|\/posts\//);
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
