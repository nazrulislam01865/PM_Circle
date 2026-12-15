import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL(`../../${f}`,import.meta.url),'utf8');
const settings=read('resources/js/pages/admin/CareerTrendSettings.tsx');
test('admin groups settings in existing tabs and reuses routing and image controls',()=>{
    for(const title of ['Data sources & ingestion','AI prompt & model','Run history','System Prompt / Editorial Instruction','Image Prompting Rule','Taxonomy & Tagging Rules'])assert.ok(settings.includes(title));
    assert.match(read('resources/js/components/admin/career-trends/TrendReportTabs.tsx'), /Review & publishing/);
    assert.match(settings, /<ConnectionPanel[^>]*feature="career-trends"/);
    assert.match(settings, /<EditorialImageConnectionPicker sharedWith="Daily Challenge"/);
    assert.match(settings, /form\.put\(applicationUrl\('\/admin\/ai\/insights'\)/);
});
test('source checklist edits existing policy and readiness is only explicit',()=>{
    const list=read('resources/js/components/admin/career-trends/SourceDomainChecklist.tsx');
    const readiness=read('resources/js/components/admin/career-trends/SourceReadiness.tsx');
    assert.match(settings, /preferred_domains:allowed,excluded_domains:excluded/);
    assert.match(list, /nextAllowed\.push\(domain\); else nextExcluded\.push\(domain\)/);
    assert.match(readiness, /onClick=\{\(\)=>void check\(\)\}/);
    assert.match(readiness, /\/admin\/ai\/insights\/drafts\//);
    assert.match(readiness, /source-test/);
    assert.match(readiness, /source-readiness/);
    assert.doesNotMatch(readiness, /useEffect|setInterval/);
});
test('editorial word limits apply both to generated drafts and revision validation',()=>{
    const template=read('app/Domain/Careers/Services/CareerTrendArticleTemplate.php');
    assert.match(template, /'editorial' => \[400, 600\]/);
    assert.match(template, /\$length = ! empty\(\$settings\['prototype_template'\]\) \? 'editorial' : \$settings\['article_length'\];/);
    assert.match(template, /self::bodyLimits\(\$length\)/);
    assert.match(template, /self::bodyLimits\(\$meta\['articleLength'\]\)/);
    assert.match(template, /report_settings\.preferred_tags/);
    assert.match(read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php'), /'preferred_tags' => \['sometimes', 'nullable', 'string', 'max:10000'\]/);
});
test('review checklist resets after edits and approval continues through audited existing API',()=>{
    const workspace=read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
    assert.match(workspace, /<ReviewChecklist checked=\{checks\}/);
    assert.match(workspace, /checks\.length!==4\|\|qualityHeld/);
    assert.match(workspace, /setChecks\(\[\]\);setContent/);
    assert.match(workspace, /Editor confirmed: source links, headline, key takeaway \(if present\) and AI disclosure/);
    assert.match(workspace, /\$\{editorial\}\/\$\{draft.id\}\/approve/);
    assert.match(workspace, /\$\{base\}\/\$\{row.id\}\/release/);
});
