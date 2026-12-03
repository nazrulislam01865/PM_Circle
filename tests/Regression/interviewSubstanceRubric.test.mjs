import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const result = JSON.parse(execFileSync('php', ['-r', `
if (!function_exists('mb_strlen')) { function mb_strlen($s) { return iconv_strlen($s, 'UTF-8'); } }
require 'app/Domain/AI/Support/AiFailure.php';
require 'app/Domain/Interview/InterviewAiReview.php';
require 'app/Domain/AI/Services/AiFeatureCatalog.php';
$c = new App\\Domain\\AI\\Services\\AiFeatureCatalog;
$code = 'interview_answer_review';
$r = ['has_substantive_answer'=>false, 'summary'=>'No meaningful attempt.', 'strengths'=>['Readable text'], 'improvements'=>['Answer the question directly.'], 'suggested_answer'=>'Describe your first steps.', 'criteria'=>array_fill_keys(['relevance','accuracy','reasoning','communication'], ['points'=>2,'evidence'=>'No substantive evidence.'])];
$out = ['nonanswer'=>$c->validate($code,$r,null,3)];
$r['has_substantive_answer']=true;
$r['criteria']['relevance']['points']=8; $r['criteria']['accuracy']['points']=7; $r['criteria']['reasoning']['points']=6; $r['criteria']['communication']['points']=8;
$out['attempt']=$c->validate($code,$r,null,3);
foreach (['missing','string','integer','invalid_score'] as $kind) { $bad=$r; if($kind==='missing') unset($bad['has_substantive_answer']); if($kind==='string') $bad['has_substantive_answer']='false'; if($kind==='integer') $bad['has_substantive_answer']=0; if($kind==='invalid_score') {$bad['has_substantive_answer']=false; $bad['criteria']['accuracy']['points']=11;} try{$c->validate($code,$bad,null,3);$out[$kind]='accepted';}catch(App\\Domain\\AI\\Support\\AiFailure $e){$out[$kind]=$e->safeCode;} }
unset($r['has_substantive_answer']); $out['legacy']=$c->validate($code,$r,null,2)['score']; echo json_encode($out);
`], { encoding:'utf8' }));
test('AI-classified non-answer receives zero on every criterion even if raw points were positive',()=>{assert.equal(result.nonanswer.score,0); assert.deepEqual(Object.values(result.nonanswer.criteria).map(x=>x.points),[0,0,0,0]);assert.deepEqual(result.nonanswer.strengths,[]);assert.equal(result.nonanswer.improvements.length,1);});
test('substantive attempt retains evidence-based weighted score',()=>assert.equal(result.attempt.score,7.2));
for(const field of ['missing','string','integer','invalid_score']) test(`rejects ${field} classification or score`,()=>assert.equal(result[field],'INVALID_AI_RESPONSE'));
test('queued legacy v2 evaluations still use original response shape',()=>assert.equal(result.legacy,7.2));
test('new requests and connection diagnostics share v3 rubric; no local answer-length heuristic',()=>{const r=read('app/Domain/Interview/InterviewAiReview.php');assert.match(r,/SCHEMA_VERSION = 3/);assert.match(r,/short but substantive/);assert.match(r,/Judge meaning in context, not word count/);for(const f of ['AiGateway','FeatureConnectionStatus']) assert.match(read(`app/Domain/AI/Services/${f}.php`),/InterviewAiReview::SCHEMA_VERSION/);assert.match(read('app/Domain/AI/Services/AiExecutionService.php'),/InterviewAiReview::SUBSTANCE_INSTRUCTIONS/);assert.match(read('app/Domain/AI/Services/ResumeCreditPricing.php'),/InterviewAiReview::SUBSTANCE_INSTRUCTIONS/);});
test('question type and difficulty are grouped on the right using shared spacing tokens',()=>{assert.match(read('resources/js/pages/interview/Practice.tsx'),/<div className="pm-if-question-tags"><span className="pm-if-tag">\{question.type_label \?\? question.type\}<\/span><Difficulty question=\{question\}\/><\/div>/);assert.match(read('resources/css/pm-interview.css'),/\.pm-if-question-tags\s*\{[^}]*justify-content:flex-end;[^}]*gap:var\(--s2\);[^}]*margin-inline-start:auto;/);});
