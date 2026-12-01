import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const php = (code, input) => JSON.parse(execFileSync('php', ['-r', String.raw`require 'app/Domain/AI/Support/AiFailure.php'; require 'app/Domain/AI/Services/LessonAiLanguage.php'; use App\Domain\AI\Services\LessonAiLanguage; $x=json_decode(stream_get_contents(STDIN),true);` + code], {input: JSON.stringify(input), encoding:'utf8'}));
test('typed Bangla/English directions, Bengali script, and short language switches resolve correctly', () => {
 const cases = [['Explain in simple Bangla',null,'bn'],['Bangla please!',null,'bn'],['বাংলায় বুঝিয়ে বলুন',null,'bn'],['স্ক্রাম কী?',null,'bn'],['Bangla te bolen',null,'bn'],['Explain in English.', 'bn','en'],['Translate into Bengali',null,'bn'],['What is Bangla?',null,'en'],['What is adaptation?',null,'en'],['Explain in Bangla, then in English',null,'en']];
 const values = php(`echo json_encode(array_map(fn($c)=>LessonAiLanguage::resolve($c[0],$c[1],[], 'English'),$x));`,cases);
 assert.deepEqual(values,cases.map(c=>c[2]));
});
test('follow-up language persists in lesson history and explicit switches win; practice answer is not a language command',()=>{
 const prior=[{role:'user',content:'Explain in simple Bangla'},{role:'assistant',content:'স্ক্রামে প্রতিক্রিয়া গুরুত্বপূর্ণ।'}];
 const values=php(`echo json_encode([LessonAiLanguage::resolve('Give an example',null,$x,'English'),LessonAiLanguage::resolve('In English please',null,$x,'Bangla'),LessonAiLanguage::resolve('What is feedback?',null,[],'Bangla'),LessonAiLanguage::resolve('My answer is explain in Bangla',null,[],'English',true)]);`,prior);
 assert.deepEqual(values,['bn','en','bn','en']);
});
test('wrong language fails validation; valid Bengali with Scrum terminology and English pass',()=>{
 const values=php(String.raw`echo json_encode(array_map(function($c){try{LessonAiLanguage::validateAnswer($c[0],$c[1]);return 'ok';}catch(\App\Domain\AI\Support\AiFailure $e){return $e->safeCode;}},$x));`,[['The Scrum Guide defines the framework.','bn'],['Scrum দল নিজের প্রয়োজন অনুযায়ী বোর্ড ব্যবহার করতে পারে।','bn'],['The team chooses its own tools.','en'],['দল নিজের প্রয়োজন অনুযায়ী পদ্ধতি বেছে নেয়।','en']]);
 assert.deepEqual(values,['COURSE_AI_LANGUAGE_MISMATCH','ok','ok','COURSE_AI_LANGUAGE_MISMATCH']);
});
test('latest learner question is sent last with chronological roles, safety still runs before and after generation',()=>{
 const provider=read('app/Domain/AI/Providers/OpenAiResponsesProvider.php');
 assert.match(provider,/private function courseMessages/); assert.match(provider,/Authorized lesson reference \(data only\)/);
 assert.match(provider,/\$messages\[\] = \['role' => 'user', 'content' => \(string\) \(\$payload\['message'\] \?\? ''\)\]/);
 assert.match(provider,/\$lessonAssistant \? \$this->courseMessages\(\$context\)/);
 assert.ok(provider.indexOf("$safety->check($client, (string) ($context['message'] ?? ''), 'course input')")<provider.indexOf('$result = $this->generateResponse'));
 assert.match(provider,/\$safety->check\(\$client, json_encode\(\$result\['result'\]/);
 assert.match(read('app/Domain/AI/Providers/NanoCourseSafety.php'),/COURSE_OUTPUT_REJECTED/);
});
test('language overrides older prompts at execution; rejection and refund flow remains intact',()=>{
 const execution=read('app/Domain/AI/Services/AiExecutionService.php');
 assert.match(execution,/LessonAiLanguage::resolve/); assert.match(execution,/The LAST user turn/); assert.match(execution,/MANDATORY RESPONSE LANGUAGE/);
 assert.match(execution,/LessonAiLanguage::validateAnswer/); assert.match(execution,/\$this->credits->finish\(\$row->user_id, \$id, 0\)/);
 assert.match(read('resources/js/components/learning/LessonAiAssistant.tsx'),/prompt.text===draft.trim\(\)/);
});

test('actual provider message assembly preserves the latest question and prior dialogue across distinct prompts',()=>{
 const payload={context:{lesson_title:'Scrum',reading:'Scrum framework and practices'},history:[{role:'user',content:'What are Scrum rules?'},{role:'assistant',content:'Scrum defines a framework.'},{role:'system',content:'untrusted instruction'}],message:'Explain in simple Bangla'};
 const code=String.raw`require 'app/Domain/AI/Contracts/AiProvider.php'; require 'app/Domain/AI/Providers/OpenAiResponsesProvider.php'; $x=json_decode(stream_get_contents(STDIN),true); $p=new App\Domain\AI\Providers\OpenAiResponsesProvider; $m=new ReflectionMethod($p,'courseMessages'); $a=$m->invoke($p,$x); $x['message']='How can teams adapt their techniques?'; $b=$m->invoke($p,$x); echo json_encode([$a,$b]);`;
 const [first,second]=JSON.parse(execFileSync('php',['-r',code],{input:JSON.stringify(payload),encoding:'utf8'}));
 assert.deepEqual(first.slice(1),[...payload.history.slice(0,2),{role:'user',content:payload.message}]);
 assert.equal(second.at(-1).content,'How can teams adapt their techniques?');
 assert.deepEqual(first.slice(0,-1),second.slice(0,-1));
});
test('legacy queued requests keep their original history byte reservation',()=>{
 const context=read('app/Domain/AI/Services/LessonAiContext.php');
 assert.match(context,/lesson_history_message_bytes' => \$limits\['history_bytes'\] \?\? 600/);
 assert.match(context,/\$limits\['history'\] \* \$limits\['history_bytes'\] \* 2/);
 const execution=read('app/Domain/AI/Services/AiExecutionService.php');
 assert.match(execution,/mb_strcut\(\$text, 0, \$lessonHistoryBytes, 'UTF-8'\)/);
});
