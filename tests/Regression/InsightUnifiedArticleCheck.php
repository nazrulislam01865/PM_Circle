<?php
require __DIR__.'/../../app/Domain/AI/Support/AiFailure.php';
require __DIR__.'/../../app/Domain/AI/Contracts/AiProvider.php';
require __DIR__.'/../../app/Domain/AI/Services/AiFeatureCatalog.php';
require __DIR__.'/../../app/Domain/AI/Providers/CompatibleChatProvider.php';
require __DIR__.'/../../app/Domain/Trends/InsightReaderDocument.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendResearch.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendArticleTemplate.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendSettings.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendGeneration.php';
require __DIR__.'/../../app/Domain/DailyChallenge/Services/WorkspaceRules.php';
use App\Domain\Careers\Services\CareerTrendArticleTemplate as Template;
use App\Domain\Careers\Services\CareerTrendSettings as Settings;
use App\Domain\Careers\Services\CareerTrendGeneration as Generation;
use App\Domain\AI\Support\AiFailure;
function check(bool $ok, string $message): void { if (!$ok) throw new RuntimeException($message); echo "PASS: $message\n"; }
function reject(callable $fn, string $rule): void { try { $fn(); } catch (AiFailure $e) { check(($e->details['template_rule'] ?? '') === $rule, 'Reject '.$rule); return; } throw new RuntimeException('Accepted invalid '.$rule); }
$settings = Settings::current(['minimum_sources'=>'1','cover_enabled'=>false,'primary_category'=>'AI & Technology','template_opening'=>'Use a specific lead.','template_body'=>'My editorial instructions']);
check($settings['editorial_template_version']===2 && $settings['sections']===['article_body','key_takeaway','sources'],'New contract is active');
check(str_contains($settings['template_article_body'],'Use a specific lead.') && !isset($settings['template_opening']) && $settings['template_body']==='My editorial instructions','Preserve legacy custom guidance without retired fields');
$long = str_repeat('Editorial wording. ', 1200);
$settings=Settings::generationSettings(Settings::current(array_replace($settings,['template_article_body'=>$long,'template_key_takeaway'=>null])));
check(!isset($settings['primary_category']) && $settings['categories']===Template::CATEGORIES, 'Unified writer receives every approved category instead of retired override');
check($settings['template_article_body']===$long && $settings['template_key_takeaway']==='', 'Long body guidance preserved and blank takeaway accepted');
check(str_contains(Template::instructions($settings),'template_article_body') && str_contains(Template::instructions($settings),'template_key_takeaway'), 'Writer uses both new guidance fields');
$source=['id'=>'S1','url'=>'https://pmi.org/research','publisher'=>'PMI','title'=>'Project delivery research','published_at'=>'2026-12-10 00:00:00'];
$extra=['id'=>'S2','url'=>'https://ilo.org/report','publisher'=>'ILO','title'=>'Career report','published_at'=>'2026-12-10 00:00:00'];
$context=['research_date'=>'2026-12-11','report_settings'=>$settings,'verified_sources'=>[$source,$extra]];
$paragraph=trim(str_repeat('Project delivery teams can use evidence to improve planning and communication across responsibilities. ',7));
$article=['title'=>'Communication and planning skills matter for modern project managers','summary'=>'Recent sources discuss communication and planning skills for project managers, outlining practical ways that teams can improve coordination and make more informed decisions about project delivery.', 'category'=>'Career Trends','article_type'=>'Trend Analysis','geography'=>['Global'],'language'=>'en','event_date'=>'2026-12-10','tags'=>['Planning','Communication','Delivery'],'sections'=>[
    ['kind'=>'article_body','heading'=>null,'paragraphs'=>array_fill(0,5,$paragraph),'source_ids'=>['S1']],
    ['kind'=>'stats','heading'=>'Key Figures','paragraphs'=>null,'items'=>[['87%','Teams using structured planning'],['42%','Improvement in delivery speed']],'source_ids'=>['S1']],
    ['kind'=>'list','heading'=>'Recommended Actions','paragraphs'=>null,'items'=>['Adopt evidence-based planning','Improve cross-team communication','Track delivery metrics'],'ordered'=>true,'source_ids'=>['S2']],
], 'sources'=>[['id'=>'S1','url'=>$source['url'],'publisher'=>'PMI','title'=>'Typo in title','published_date'=>'2026-12-09'],['id'=>'S2','url'=>$extra['url'],'publisher'=>'ILO','title'=>$extra['title'],'published_date'=>'2026-12-10']], 'image_brief'=>null,'image_alt'=>null];
$ready=['status'=>'ready','reason'=>null,'article'=>$article];
$draft=Template::prepare($ready,$context);
check(!isset($draft['article_meta']['keyTakeawayBlock']) && $draft['article_meta']['editorialTemplateVersion']===2,'Accept unified article without takeaway');
check($draft['article_meta']['articleSources'][0]['title']===$source['title'] && $draft['article_meta']['articleSources'][0]['published_date']==='2026-12-10','Canonical evidence metadata, not model transcription');
check($draft['source_urls']===[$source['url'],$extra['url']], 'Both sources used by rich blocks');
check(Template::revise($draft,$draft)===$draft,'Article without takeaway round trips through editor');
$takeaway='Use evidence to support planning decisions.';
$with=$ready; $with['article']['sections'][]=['kind'=>'key_takeaway','heading'=>null,'paragraphs'=>[$takeaway],'source_ids'=>['S1']];
// $with already has the stats+list rich blocks from $ready, plus key_takeaway appended at end
$d=Template::prepare($with,$context);
check(explode("\n\n",$d['body_markdown'])[$d['article_meta']['keyTakeawayBlock']]===$takeaway,'Optional takeaway mapped to exact block');
check(Template::revise($d,$d)===$d && $d['article_meta']['readMinutes']===$draft['article_meta']['readMinutes'],'Optional takeaway excluded from body count and editor word limit');
$multi=$ready; $multi['article']['sections']=[['kind'=>'article_body','heading'=>null,'paragraphs'=>[$paragraph,$paragraph],'source_ids'=>['S1']],['kind'=>'article_body','heading'=>'A natural heading','paragraphs'=>[$paragraph,$paragraph,$paragraph],'source_ids'=>['S1']],['kind'=>'stats','heading'=>null,'paragraphs'=>null,'items'=>[['65%','Adoption rate'],['3x','Efficiency gain']],'source_ids'=>['S1']],['kind'=>'table','heading'=>'Comparison','paragraphs'=>null,'title'=>'Skills Matrix','headers'=>['Skill','Level'],'rows'=>[['Planning','High'],['Communication','Medium']],'source_ids'=>['S1']]];
check(str_contains(Template::prepare($multi,$context)['body_markdown'],'## A natural heading'),'Multiple natural body blocks accepted');
$bad=$ready; $bad['article']['sections'][0]['source_ids']=['S999'];reject(fn()=>Template::prepare($bad,$context),'section_citations');
$bad=$ready; $bad['article']['sources'][0]['url']='https://pmi.org/fake';reject(fn()=>Template::prepare($bad,$context),'source_identity');
$bad=$context; $bad['report_settings']['minimum_sources']='3';reject(fn()=>Template::prepare($ready,$bad),'source_count');
$bad=$context; $bad['verified_sources'][0]['published_at']='2025-12-10';reject(fn()=>Template::prepare($ready,$bad),'source_freshness');
$bad=$ready; $bad['article']['sections'][0]['paragraphs']=['Too short.'];reject(fn()=>Template::prepare($bad,$context),'body_length');
$bad=$ready; $bad['article']['sections'][0]['kind']='opening';$bad['article']['sections']=[$bad['article']['sections'][0]];reject(fn()=>Template::prepare($bad,$context),'article_structure');
$proseOnly=$ready; $proseOnly['article']['sections']=[$proseOnly['article']['sections'][0]]; $proseOnly['article']['sections'][0]['source_ids']=['S1','S2'];
check(count(Template::prepare($proseOnly,$context)['article_meta']['readerDocument']['blocks'])===5,'Evidence-supported prose-only layout accepted');
$schema=Template::constrainSchema(Template::schema(false),$context);
$kindEnum=$schema['properties']['article']['properties']['sections']['items']['properties']['kind']['enum'];check(in_array('article_body',$kindEnum,true)&&in_array('key_takeaway',$kindEnum,true)&&in_array('stats',$kindEnum,true)&&in_array('chart',$kindEnum,true)&&in_array('table',$kindEnum,true)&&in_array('callout',$kindEnum,true),'Provider schema matches the new contract');
$strictSections = [
    ['kind'=>'article_body','heading'=>null,'source_ids'=>['S1'],'paragraphs'=>array_fill(0,5,$paragraph),'title'=>null,'attribution'=>null,'items'=>null,'headers'=>null,'rows'=>null,'unit'=>null,'note'=>null,'chart_type'=>null,'ordered'=>null,'photo'=>null,'alt'=>null,'caption'=>null,'level'=>null],
    ['kind'=>'stats','heading'=>'Key Figures','source_ids'=>['S1'],'paragraphs'=>null,'title'=>null,'attribution'=>null,'items'=>[['87%','Adoption'],['42%','Speed']],'headers'=>null,'rows'=>null,'unit'=>null,'note'=>null,'chart_type'=>null,'ordered'=>null,'photo'=>null,'alt'=>null,'caption'=>null,'level'=>null],
    ['kind'=>'chart','heading'=>null,'source_ids'=>['S1'],'paragraphs'=>null,'title'=>'Growth','attribution'=>null,'items'=>[['Q1',25],['Q2',40]],'headers'=>null,'rows'=>null,'unit'=>'%','note'=>'YoY','chart_type'=>'line','ordered'=>null,'photo'=>null,'alt'=>null,'caption'=>null,'level'=>null],
    ['kind'=>'callout','heading'=>'Caveat','source_ids'=>['S2'],'paragraphs'=>['Evidence scope is limited to surveyed firms.'],'title'=>null,'attribution'=>null,'items'=>null,'headers'=>null,'rows'=>null,'unit'=>null,'note'=>null,'chart_type'=>null,'ordered'=>null,'photo'=>null,'alt'=>null,'caption'=>null,'level'=>null],
];
$strictReady = ['status'=>'ready','reason'=>null,'article'=>array_replace($article, [
    'sections'=>$strictSections,
    'sources'=>[['id'=>'S1','url'=>$source['url'],'publisher'=>'PMI','title'=>$source['title'],'published_date'=>'2026-12-10'],['id'=>'S2','url'=>$extra['url'],'publisher'=>'ILO','title'=>$extra['title'],'published_date'=>'2026-12-10']],
])];
$catalog = new \App\Domain\AI\Services\AiFeatureCatalog();
$validated = $catalog->validate('trend_draft', $strictReady, null, 4, $schema);
$prepared = Template::prepare($validated, $context);
check(in_array('callout', array_column($prepared['article_meta']['readerDocument']['blocks'], 'type'), true), 'Constrained schema validates callout, stats, and chart through AiFeatureCatalog');
check(($findChart = array_values(array_filter($prepared['article_meta']['readerDocument']['blocks'], static fn ($b) => ($b['type'] ?? null) === 'chart'))[0]['chartType'] ?? null) === 'line', 'Chart type reaches reader document');
check(isset($prepared['article_meta']['readerPresentation']['typography'], $prepared['article_meta']['readerPresentation']['fontSize']), 'Reader presentation snapshot stored on article');
$badChart = $strictReady; $badChart['article']['sections'][2]['chart_type'] = 'pie'; reject(fn()=>Template::prepare($badChart,$context),'article_block');
$restrictedChart = $context; $restrictedChart['report_settings']['writing_guidelines']['preferred_charts'] = ['Bar'];
reject(fn()=>Template::prepare($strictReady,$restrictedChart),'article_block');
$badImage = $ready; $badImage['article']['sections'][2] = ['kind'=>'image','heading'=>null,'paragraphs'=>null,'items'=>null,'photo'=>'https://example.org/x.png','alt'=>'Example','caption'=>'Example','source_ids'=>['S2']];
reject(fn()=>Template::prepare($badImage,$context),'article_structure');
$editedBody = str_replace(['## Caveat', 'Project delivery teams can use evidence'], ['## Revised caveat', 'Edited project delivery teams can use evidence'], $prepared['body_markdown']);
$revisedPrepared = Template::revise(['title'=>$prepared['title'], 'summary'=>$prepared['summary'], 'body_markdown'=>$editedBody, 'source_urls'=>$prepared['source_urls']], $prepared);
check(isset($revisedPrepared['article_meta']['readerDocument']), 'Editor prose edit preserves reader document');
$origBlocks = $prepared['article_meta']['readerDocument']['blocks'];
$newBlocks = $revisedPrepared['article_meta']['readerDocument']['blocks'];
check(array_column($newBlocks, 'type') === array_column($origBlocks, 'type'), 'Edited reader document keeps block order');
$findBlock = static fn (array $blocks, string $type) => array_values(array_filter($blocks, static fn ($b) => ($b['type'] ?? null) === $type))[0] ?? null;
check($findBlock($newBlocks, 'stats') === $findBlock($origBlocks, 'stats') && $findBlock($newBlocks, 'chart') === $findBlock($origBlocks, 'chart'), 'Editor prose edit leaves rich blocks unchanged');
check(($findBlock($newBlocks, 'callout')['title'] ?? null) === 'Revised caveat', 'Callout heading edit becomes callout title');
check(str_contains($findBlock($newBlocks, 'paragraph')['text'] ?? '', 'Edited project delivery teams'), 'Edited prose reaches reader document');
$callTake = $ready;
$callTake['article']['sections'] = [
    $article['sections'][0],
    $article['sections'][1],
    ['kind'=>'callout','heading'=>'Caveat','title'=>null,'paragraphs'=>['Context text for the figures.'],'source_ids'=>['S1']],
    ['kind'=>'key_takeaway','heading'=>null,'paragraphs'=>['Takeaway text here.'],'source_ids'=>['S1']],
];
$ct = Template::prepare($callTake, $context);
$ctBody = str_replace(['## Caveat', 'Takeaway text here.'], ['## Revised caveat', 'Edited takeaway text here.'], $ct['body_markdown']);
$ctRevised = Template::revise(['title'=>$ct['title'], 'summary'=>$ct['summary'], 'body_markdown'=>$ctBody, 'source_urls'=>$ct['source_urls']], $ct);
$callouts = array_values(array_filter($ctRevised['article_meta']['readerDocument']['blocks'], static fn ($b) => ($b['type'] ?? null) === 'callout'));
check(count($callouts) === 2 && ($callouts[0]['title'] ?? null) === 'Revised caveat' && !isset($callouts[1]['title']) && ($callouts[1]['text'] ?? null) === 'Edited takeaway text here.', 'Callout edit does not leak title or text into key takeaway');
$strictJsonObj = json_decode(json_encode($strictReady, JSON_THROW_ON_ERROR));
check(\App\Domain\AI\Providers\CompatibleChatProvider::matchesSchema($strictJsonObj, $schema), 'CompatibleChatProvider matchesSchema accepts rich constrained sections');
$restricted = $context;
$restricted['report_settings']['writing_guidelines']['allowed_blocks'] = ['stats', 'callout'];
$disallowedTable = $ready;
$disallowedTable['article']['sections'][] = ['kind'=>'table','heading'=>'T','title'=>'T','headers'=>['A'],'rows'=>[['1']],'source_ids'=>['S2']];
reject(fn()=>Template::prepare($disallowedTable,$restricted),'article_structure');
check(!str_contains(Generation::corrective('TREND_TEMPLATE_MISMATCH','section_order',true),'why_it_matters'),'Legacy failure diagnostics use unified correction');
check(!Template::unified(Settings::normalize(['prototype_template'=>true])),'Old snapshots retain old contract');
