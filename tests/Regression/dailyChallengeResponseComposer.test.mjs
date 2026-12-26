import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const response=readFileSync(new URL('../../resources/js/components/scenarios/GrowthChallengeResponse.tsx',import.meta.url),'utf8');
const composer=readFileSync(new URL('../../resources/js/components/community/GrowthCommentComposer.tsx',import.meta.url),'utf8');
const detail=readFileSync(new URL('../../resources/js/pages/scenarios/Show.tsx',import.meta.url),'utf8');
test('main answer uses the real shared compact discussion composer without unsupported attachments or mentions',()=>{
  assert.match(response,/<GrowthCommentComposer\s/);
  assert.doesNotMatch(response,/<textarea[\s>]/);
  for(const key of ['bodyValue={body}','onBodyChange=','allowMedia={false}','allowMentions={false}','maxLength={10000}','minLength={2}','Write your response'])assert.ok(response.includes(key),key);
  assert.ok(detail.includes("avatarName={auth.user?.name ?? 'Member'}"));
});
test('answer draft, visibility and original AI-response transport remain owned by the challenge',()=>{
  for(const key of ["'/response-draft'", "method: 'PUT'", "draft?.body", "const visibility = defaultVisibility", "'/responses'", '{ body, visibility }', 'reviewAvailable ? \'Submit for AI feedback\' : \'Submit response\''])assert.ok(response.includes(key),key);
  // Responses are shared with every member: no visibility select in the composer.
  assert.ok(!response.includes('<select'));
  assert.match(composer,/const body = bodyValue \?\? localBody/);
  assert.match(composer,/if \(bodyValue === undefined\) setBody\(''\)/);
});

test('takeaway precedes response, repeated comments use normal submission, extra response helper paragraphs are absent',()=>{
  assert.ok(detail.indexOf('{content.detail.takeawayTitle}') < detail.indexOf('{content.response.title}'));
  assert.match(detail,/followUp defaultVisibility=/);
  assert.ok(!response.includes('80–200 words suggested'));
  assert.ok(!response.includes('using the send icon above'));
  assert.ok(response.includes('unicodeLimit'));
  assert.ok(composer.includes('Array.from(typed).slice(0, maxLength)'));
});
