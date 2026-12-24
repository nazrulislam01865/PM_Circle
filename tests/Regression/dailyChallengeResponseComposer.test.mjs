import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const response=readFileSync(new URL('../../resources/js/components/scenarios/GrowthChallengeResponse.tsx',import.meta.url),'utf8');
const composer=readFileSync(new URL('../../resources/js/components/community/GrowthCommentComposer.tsx',import.meta.url),'utf8');
const detail=readFileSync(new URL('../../resources/js/pages/scenarios/Show.tsx',import.meta.url),'utf8');
test('main answer uses the real shared compact discussion composer without unsupported attachments or mentions',()=>{
  assert.match(response,/<GrowthCommentComposer\s/);
  assert.doesNotMatch(response,/<textarea[\s>]/);
  for(const key of ['bodyValue={body}','onBodyChange=','allowMedia={false}','allowMentions={false}','maxLength={10000}','minLength={2}','editorLabel="Write your response"'])assert.ok(response.includes(key),key);
  assert.ok(detail.includes("avatarName={auth.user?.name ?? 'Member'}"));
});
test('answer draft, visibility and original AI-response transport remain owned by the challenge',()=>{
  for(const key of ["'/response-draft'", "method: 'PUT'", "draft?.body", "draft?.visibility", "'/responses'", '{ body, visibility }', 'reviewAvailable ? \'Submit for AI feedback\' : \'Submit response\''])assert.ok(response.includes(key),key);
  assert.match(composer,/const body = bodyValue \?\? localBody/);
  assert.match(composer,/if \(bodyValue === undefined\) setBody\(''\)/);
});
