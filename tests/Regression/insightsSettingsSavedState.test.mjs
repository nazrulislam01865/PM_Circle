import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {settingsMatch} from '../../resources/js/components/admin/career-trends/settingsState.ts';
const read=f=>readFileSync(new URL(`../../${f}`,import.meta.url),'utf8');
const page=read('resources/js/pages/admin/CareerTrendSettings.tsx');
test('saved state uses normalized server values rather than submitted values',()=>{
    const submitted={ai_provider:'openai',keywords:'PM,Agile',publish_days:['3','1'],publish_times:['18:00','09:00'],publishing_mode:'approval'};
    const persisted={...submitted,keywords:'PM, Agile',publish_days:['1','3'],publish_times:['09:00','18:00']};
    assert.equal(settingsMatch(submitted,persisted),false);
    assert.equal(settingsMatch({...persisted},persisted),true);
    assert.equal(settingsMatch({...persisted,publishing_mode:'automatic'},persisted),false);
    assert.match(page,/setSavedSettings\(saved\);form\.setData\(saved\);form\.setDefaults\(saved\)/);
});
test('connection routing updates and object key ordering do not mark the editorial form dirty',()=>{
    assert.equal(settingsMatch({keywords:'PM',ai_provider:'other',automation_enabled:true},{automation_enabled:true,ai_provider:'openai',keywords:'PM'}),true);
    assert.equal(settingsMatch({keywords:'PM',automation_enabled:false},{keywords:'PM',automation_enabled:true}),false);
});
test('navigation, cancel and test generation use the same saved baseline',()=>{
    assert.doesNotMatch(page,/form\.isDirty/);
    assert.match(page,/dirty&&!window\.confirm/);
    assert.match(page,/savedSettings,ai_provider:settings\.ai_provider/);
    assert.match(page,/testing\|\|form\.processing\|\|dirty/);
    assert.match(page,/disabled=\{dirty\|\|form\.processing\}/);
});
test('publishing choices are mutually exclusive and automatic mode requires quality checks',()=>{
    assert.match(page,/'approval','Editorial approval'/);
    assert.match(page,/'automatic','Publish automatically'/);
    assert.match(page,/type="radio" name="insight-publishing-mode"/);
    assert.match(page,/quality_enabled:value==='automatic'\?true:data\.quality_enabled/);
    const service=read('app/Domain/AI/Services/AiEditorialService.php');
    assert.match(service,/str_starts_with\(\$draft->slot_key, 'trend-scheduled:'\)/);
    assert.match(service,/where\('rights_status', 'verified'\)/);
    assert.match(service,/\['article_meta'\]\['publishingMode'\]/);
});
test('manual and scheduled generation pass current settings into the same generation contract',()=>{
    const controller=read('app/Http/Controllers/Admin/AI/CareerTrendWorkspaceController.php');
    const schedule=read('app/Console/Commands/PrepareCareerTrends.php');
    const research=read('app/Domain/Careers/Services/CareerTrendResearchQueue.php');
    const writer=read('app/Domain/AI/Services/AiEditorialService.php');
    assert.match(controller,/\$settings = \$policy->get\(\)/);
    assert.match(schedule,/\$settings = \$policy->get\(\)/);
    assert.match(research,/\$settings = app\(CareerTrendSettings::class\)->get\(\)/);
    assert.match(writer,/CareerTrendSettings::generationSettings\(\$settings\)/);
    assert.match(read('app/Domain/AI/Services/AiExecutionService.php'),/CareerTrendArticleTemplate::prepare\(\$validated, \$input\)/);
});
