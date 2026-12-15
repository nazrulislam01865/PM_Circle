<?php
require __DIR__.'/../../app/Domain/AI/Support/AiFailure.php';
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
], 'sources'=>[['id'=>'S1','url'=>$source['url'],'publisher'=>'PMI','title'=>'Typo in title','published_date'=>'2026-12-09'],['id'=>'S2','url'=>$extra['url'],'publisher'=>'ILO','title'=>$extra['title'],'published_date'=>'2026-12-10']], 'image_brief'=>null,'image_alt'=>null];
$ready=['status'=>'ready','reason'=>null,'article'=>$article];
$draft=Template::prepare($ready,$context);
check(!isset($draft['article_meta']['keyTakeawayBlock']) && $draft['article_meta']['editorialTemplateVersion']===2,'Accept unified article without takeaway');
check($draft['article_meta']['articleSources'][0]['title']===$source['title'] && $draft['article_meta']['articleSources'][0]['published_date']==='2026-12-10','Canonical evidence metadata, not model transcription');
check($draft['source_urls']===[$source['url']], 'Prune unused verified source');
check(Template::revise($draft,$draft)===$draft,'Article without takeaway round trips through editor');
$takeaway='Use evidence to support planning decisions.';
$with=$ready; $with['article']['sections'][]=['kind'=>'key_takeaway','heading'=>null,'paragraphs'=>[$takeaway],'source_ids'=>['S1']];
$d=Template::prepare($with,$context);
check(explode("\n\n",$d['body_markdown'])[$d['article_meta']['keyTakeawayBlock']]===$takeaway,'Optional takeaway mapped to exact block');
check(Template::revise($d,$d)===$d && $d['article_meta']['readMinutes']===$draft['article_meta']['readMinutes'],'Optional takeaway excluded from body count and editor word limit');
$multi=$ready; $multi['article']['sections']=[['kind'=>'article_body','heading'=>null,'paragraphs'=>[$paragraph,$paragraph],'source_ids'=>['S1']],['kind'=>'article_body','heading'=>'A natural heading','paragraphs'=>[$paragraph,$paragraph,$paragraph],'source_ids'=>['S1']]];
check(str_contains(Template::prepare($multi,$context)['body_markdown'],'## A natural heading'),'Multiple natural body blocks accepted');
$bad=$ready; $bad['article']['sections'][0]['source_ids']=['S999'];reject(fn()=>Template::prepare($bad,$context),'section_citations');
$bad=$ready; $bad['article']['sources'][0]['url']='https://pmi.org/fake';reject(fn()=>Template::prepare($bad,$context),'source_identity');
$bad=$context; $bad['report_settings']['minimum_sources']='2';reject(fn()=>Template::prepare($ready,$bad),'source_count');
$bad=$context; $bad['verified_sources'][0]['published_at']='2025-12-10';reject(fn()=>Template::prepare($ready,$bad),'source_freshness');
$bad=$ready; $bad['article']['sections'][0]['paragraphs']=['Too short.'];reject(fn()=>Template::prepare($bad,$context),'body_length');
$bad=$ready; $bad['article']['sections'][0]['kind']='opening';reject(fn()=>Template::prepare($bad,$context),'article_structure');
$schema=Template::constrainSchema(Template::schema(false),$context);
check($schema['properties']['article']['properties']['sections']['items']['properties']['kind']['enum']===['article_body','key_takeaway'],'Provider schema matches the new contract');
check(!str_contains(Generation::corrective('TREND_TEMPLATE_MISMATCH','section_order',true),'why_it_matters'),'Legacy failure diagnostics use unified correction');
check(!Template::unified(Settings::normalize(['prototype_template'=>true])),'Old snapshots retain old contract');
