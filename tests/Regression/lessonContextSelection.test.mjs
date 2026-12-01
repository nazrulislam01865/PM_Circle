import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url),'utf8');
// Test-only mbstring shim for minimal PHP images; production Laravel requires mbstring.
const bootstrap = String.raw`if (!function_exists('mb_strlen')) {
function mb_strlen($s){return iconv_strlen($s,'UTF-8');}
function mb_substr($s,$start,$length=null){return iconv_substr($s,$start,$length,'UTF-8');}
function mb_strcut($s,$start,$length,$encoding='UTF-8'){ $s=substr($s,$start,$length); while ($s!==''&&!preg_match('//u',$s)) $s=substr($s,0,-1); return $s; }
function mb_strtolower($s){return strtolower($s);}
function mb_stripos($s,$needle){return iconv_strpos(strtolower($s),strtolower($needle),0,'UTF-8');}
}
require 'app/Domain/AI/Support/AiFailure.php'; require 'app/Domain/AI/Services/LessonAiContext.php';
use App\Domain\AI\Services\LessonAiContext;`;
function build(lesson, subject={}, question='What is feedback?', budget=6000){
 const input=JSON.stringify({lesson,subject,question,budget});
 return JSON.parse(execFileSync('php',['-r',bootstrap+String.raw`$x=json_decode(stream_get_contents(STDIN),true);try{echo json_encode(LessonAiContext::build('Course',$x['lesson'],$x['subject'],$x['question'],$x['budget']),JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);}catch(\App\Domain\AI\Support\AiFailure $e){echo json_encode(['error'=>$e->safeCode]);}`],{input,encoding:'utf8'}));
}
const lesson={title:'Planning',section_title:'Module one',learning_outcome:'Learn feedback',takeaway:'Inspect feedback',body:'Reading one\nFirst.\n\nFeedback\nSecond.',reading_sections:[{heading:'Reading one',body:'First.'},{heading:'Feedback',body:'Second.'}],cue_cards:[{question:'Why?',answer:'Learn.'}],practice_scenario:{question:'How to inspect?',answer:'Ask users.'},references:'Guide',knowledge_checks:[{correct_option:'SECRET-KEY'}],private_notes:'PRIVATE'};
test('short lessons include structured material and exclude private assessment data',()=>{
 const context=build(lesson);assert.equal(context.module_title,'Module one');assert.equal(context.context_mode,'full');assert.equal(context.reading_sections.length,2);assert.equal(context.cue_cards[0].answer,'Learn.');assert.equal(context.practice_scenario.question,'How to inspect?');assert.equal(context.practice_scenario.sample_answer,undefined);assert.doesNotMatch(JSON.stringify(context),/SECRET-KEY|PRIVATE/);
});
test('long lessons respect byte budget, prioritize active section and original orders',()=>{
 const context=build({...lesson,reading_sections:Array.from({length:8},(_,i)=>({heading:`Section ${i+1}`,body:'বাংলা তথ্য '.repeat(800)}))},{reading_section:7,focus:'reading'},'Explain the section',6000);assert.equal(context.context_mode,'selected');assert.ok(Buffer.byteLength(JSON.stringify(context))<=6000);assert.ok(context.reading_sections.some(s=>s.section_order===7));
});
test('relevant reading ranks ahead of unrelated long reading',()=>{
 const context=build({...lesson,reading_sections:[{heading:'Unrelated',body:'other '.repeat(2000)},{heading:'Adaptation',body:'Inspect and adapt. '.repeat(500)}]}, {},'What is adaptation?',6000);assert.ok(context.reading_sections.some(s=>s.section_order===2));assert.ok(Buffer.byteLength(JSON.stringify(context))<=6000);
});
test('practice scenario and revision context prioritized in long lessons',()=>{
 const large={...lesson,reading_sections:[{heading:'Huge',body:'other '.repeat(5000)}]};assert.equal(build(large,{focus:'practice'},'Explain scenario').practice_scenario.question,'How to inspect?');assert.equal(build(large,{focus:'practice_review'},'Ask users.').practice_scenario.sample_answer,'Ask users.');assert.ok(build(large,{focus:'revision'},'Help me revise').cue_cards.length);
});
test('invalid section and selection pointers fail closed; valid Unicode selection uses saved text',()=>{
 assert.equal(build(lesson,{reading_section:99}).error,'SUBJECT_NOT_ACCESSIBLE');assert.equal(build(lesson,{selection_start:999,selection_length:5}).error,'SUBJECT_NOT_ACCESSIBLE');const c=build({...lesson,body:'বাংলা পাঠ এবং feedback'},{selection_start:0,selection_length:5});assert.match(c.selected_passage,/বাংলা/);
});
test('model reference orders are filtered and duplicate/invalid references rejected',()=>{
 const result=JSON.parse(execFileSync('php',['-r',bootstrap+String.raw`echo json_encode(LessonAiContext::validateReferences(['answer'=>'x','nextStep'=>'invented','references'=>[2,99,2,1],'suggested_followups'=>['A','A','B']],['reading_sections'=>[['section_order'=>2,'heading'=>'Real']]]));`],{encoding:'utf8'}));assert.deepEqual(result.references,[2]);assert.equal(result.nextStep,'None');assert.deepEqual(result.suggested_followups,['A','B']);
});
test('settings pinned at admission and consumed without a new settings query',()=>{
 assert.match(read('app/Domain/AI/Services/AiGateway.php'),/LessonAiContext::limits\(\$feature\)/);assert.match(read('app/Domain/AI/Services/AiExecutionService.php'),/\$payload\['context'\]\['lesson_limits'\]/);assert.match(read('app/Domain/AI/Services/AiExecutionService.php'),/limit\(\$historyLimit\)/);assert.match(read('app/Domain/AI/Services/AiFeatureRouting.php'),/lesson_context_bytes.*lesson_history_messages/);
});
test('all typed DELETE endpoints accept case-insensitive confirmation and reject other words',()=>{
 for(const file of ['Admin/LearningCourseController','Community/PostManagementController','Scenario/ScenarioController']){
  const source=read(`app/Http/Controllers/${file}.php`);assert.ok(source.includes(String.raw`regex:/\A\s*DELETE\s*\z/i`));
 }
 const values=JSON.parse(execFileSync('php',['-r',String.raw`echo json_encode(array_map(fn($s)=>preg_match('/\A\s*DELETE\s*\z/i',$s), ['DELETE','delete','DeLeTe',' delete ','DE LETE','deleted','']));`],{encoding:'utf8'}));assert.deepEqual(values,[1,1,1,1,0,0,0]);assert.match(read('resources/css/pm-activity-log.css'),/\.pm-activity-clear-field \{ display: grid; gap: var\(--s3\)/);
});

test('assessment receives the full saved reference only and fails closed if missing or too large',()=>{
 const reference='Inspect stakeholder feedback. '.repeat(120);
 const result=build({...lesson,practice_scenario:{question:'What should you do?',answer:reference}},{focus:'practice_review'},'Inspect outcomes.');
 assert.equal(result.practice_scenario.sample_answer,reference);assert.equal(result.focus,'practice_review');assert.deepEqual(result.reading_sections,[]);assert.deepEqual(result.cue_cards,[]);
 assert.equal(build({...lesson,practice_scenario:{question:'Question?',answer:'A'.repeat(10000)}},{focus:'practice_review'}).error,'PRACTICE_REFERENCE_TOO_LONG');
 assert.equal(build({...lesson,practice_scenario:null},{focus:'practice_review'}).error,'SUBJECT_NOT_ACCESSIBLE');
});
