import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`,import.meta.url),'utf8');
test('title guidelines are configurable, previewed and fixed-language UI has no selector',()=>{
 const page=read('resources/js/pages/admin/CareerTrendSettings.tsx');
 assert.match(page,/\['template_title', 'Headline \(8–16 words\)'\]/);
 assert.match(page,/sectionGuidance\.map\(\(\[key, label\]\)/);
 assert.match(page,/form\.data\.template_title/);
 assert.doesNotMatch(page,/choice\('language'/);
 assert.match(read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php'),/'template_title' => \['sometimes', 'required', 'string', 'max:10000'\]/);
});
test('unique generation excludes the fixed pattern and manual correction reuses latest guidance',()=>{
 const settings=read('app/Domain/Careers/Services/CareerTrendSettings.php');
 assert.match(settings,/if \(\$settings\['unique_titles'\]\) unset\(\$settings\['title_pattern'\]\)/);
 const gateway=read('app/Domain/AI/Services/AiGateway.php');
 assert.match(read('app/Domain/Careers/Services/CareerTrendArticleTemplate.php'),/neutral English article/);
 assert.match(gateway,/CareerTrendArticleTemplate::instructions/);
 assert.match(gateway,/previous_duplicate_fields/);
 const retry=read('app/Domain/Careers/Services/CareerTrendResearchQueue.php');
 assert.match(retry,/if \(\$manual\) [\s\S]*?\['template_title','template_summary','template_tone','template_body',\.\.\.array_keys\(CareerTrendSettings::SECTION_GUIDANCE\),'unique_titles','title_pattern','history_days'\]/);
 assert.match(retry,/if \(! \$titleOnly && in_array/);
});
test('review reports the live duplicate fields and prevents committed duplicate approval or release',()=>{
 const ui=read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx');
 assert.match(ui,/Needs originality review/);
 assert.match(ui,/duplicateMessage\(duplicateFields\)/);
 assert.match(ui,/Improve with AI/);
 assert.match(ui,/qualityHeld\(detailQuality\)\|\|duplicateBlocked\|\|dirty/);
 assert.match(ui,/row\.status==='approved'&&\(!coverEnabled\|\|row\.cover_status==='ready'\|\|\(row\.optional_cover/);
 const service=read('app/Domain/AI/Services/AiEditorialService.php');
 assert.match(service,/details: \['duplicate_fields' => \$matches\]/);
 assert.equal((service.match(/\$this->assertTrendDistinct\(\$draft, \$data\)/g)??[]).length,2);
 const controller=read('app/Http/Controllers/Admin/AI/AiEditorialController.php');
 assert.match(controller,/trendDuplicates\(\$content,[^;]*, true\)/);
});
