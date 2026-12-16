import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
const panel = (name, next) => page.slice(page.indexOf(`{contentTab==='${name}'`), page.indexOf(`{contentTab==='${next}'`));

test('original editorial prompt and taxonomy are available once in the topic rotation tab', () => {
    const topics = panel('topics', 'template');
    const model = panel('model', 'publishing');
    assert.match(page, /useState<'topics'\|'template'\|'model'\|'publishing'>\('model'\)/);
    assert.match(topics, /instruction\('template_body','System Prompt \/ Editorial Instruction'/);
    assert.match(topics, /Taxonomy & Tagging Rules/);
    assert.doesNotMatch(page, /primary_category|Topic \/ Category/);
    assert.match(topics, /instruction\('preferred_tags','Tags'/);
    assert.doesNotMatch(model, /template_body|primary_category|preferred_tags|Taxonomy & Tagging Rules/);
    assert.match(model, /<ConnectionPanel/);
    assert.match(topics, /AI Badge: AI Generated/);
    assert.match(topics, /Live web research requires a compatible OpenAI Responses connection/);
    assert.match(topics, /Other writing providers use eligible verified or configured-feed evidence/);
    assert.equal([...page.matchAll(/instruction\('template_body'/g)].length, 1);
    assert.equal([...page.matchAll(/instruction\('preferred_tags'/g)].length, 1);
});
test('topic rotation is separate from original advanced safeguards', () => {
    const topics = panel('topics', 'template');
    assert.match(topics, /topic_cooldown/);
    assert.match(topics, /similarity_threshold/);
    assert.doesNotMatch(topics, /article_type|history_days/);
    const model = panel('model', 'publishing');
    assert.match(model, /Advanced generation safeguards[\s\S]*choice\('article_type'[\s\S]*choice\('history_days'/);
});
test('generation template retains only editorial image guidance', () => {
    const template = panel('template', 'model');
    assert.match(template, /Image Prompting Rule/);
    assert.match(template, /label="Image instructions \(optional\)"/);
    assert.match(template, /value=\{form.data.cover_prompt\}[^>]*onChange=\{event=>form.setData\('cover_prompt',event.target.value\)\}/);
    assert.match(template, /instruction\('template_image','Cover image brief & alt text'/);
    assert.doesNotMatch(template, /EditorialImageConnectionPicker|form.data.cover_size|form.data.cover_enabled|EditorialCoverSettings/);
    assert.doesNotMatch(page, /contentTab==='image'|Image guidelines/);
});
test('AI model tab owns both connection panels and cover generation controls', () => {
    const model = panel('model', 'publishing');
    assert.match(model, /<ConnectionPanel[^>]*feature="career-trends"[\s\S]*<EditorialImageConnectionPicker sharedWith="Daily Challenge" onSaved=\{\(\)=>router.reload\(\{only:\['coverModel','coverConnection'\]\}\)\}/);
    assert.match(model, /checked=\{form.data.cover_enabled\} onChange=\{value=>form.setData\('cover_enabled',value\)\}/);
    assert.match(model, /errorFor\('cover_enabled'\)/);
    assert.doesNotMatch(page, /cover_size|Insights cover resolution/);
    assert.match(model, /Insights and Daily Challenge use the dimensions saved/);
    assert.doesNotMatch(model, /form.data.cover_prompt|instruction\('template_image'/);
    assert.equal([...page.matchAll(/<EditorialImageConnectionPicker/g)].length, 1);
    assert.equal([...page.matchAll(/<ConnectionPanel/g)].length, 1);
});
test('custom rubric is retired without removing original publication quality safeguards', () => {
    const settings = read('app/Domain/Careers/Services/CareerTrendSettings.php');
    const execution = read('app/Domain/AI/Services/AiExecutionService.php');
    const gateway = read('app/Domain/AI/Services/AiGateway.php');
    assert.doesNotMatch(page, /Assessment criteria|quality_rubric|rubricValid/);
    assert.match(settings, /unset\([^;]*\$values\['quality_rubric'\][^;]*\)/);
    assert.doesNotMatch(settings, /QUALITY_RUBRIC/);
    assert.match(execution, /\$quality\['score'\] = array_sum\(\$scores\)/);
    assert.doesNotMatch(execution, /weightedQuality/);
    assert.doesNotMatch(gateway, /quality_rubric/);
    assert.match(page, /quality_enabled:value==='automatic'\?true:data\.quality_enabled/);
    assert.doesNotMatch(read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php'), /quality_rubric/);
    assert.doesNotMatch(read('app/Http/Controllers/Admin/AI/CareerTrendSettingsController.php'), /quality_rubric/);
});


test('keywords and enabled topics share a 200-entry limit, and research has no fixed category', () => {
    const settings = read('app/Domain/Careers/Services/CareerTrendSettings.php');
    const request = read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php');
    const research = read('app/Domain/AI/Providers/OpenAiTrendResearchProvider.php');
    assert.match(settings, /MAX_ROTATION_ENTRIES = 200/);
    assert.match(request, /count\(CareerTrendSettings::keywords[\s\S]*?> CareerTrendSettings::MAX_ROTATION_ENTRIES/);
    assert.match(request, /'max:'\.CareerTrendSettings::MAX_ROTATION_ENTRIES/);
    assert.match(page, /Up to 200 distinct keywords/);
    assert.match(page, /Up to 200 enabled topics/);
    assert.doesNotMatch(research, /primary_category|Respect the primary category/);
    assert.match(settings, /\$settings\['categories'\] = CareerTrendArticleTemplate::CATEGORIES/);
});
