<?php
// Pure generation-contract checks. Requires the same mbstring extension as Laravel.
require __DIR__.'/../../app/Domain/AI/Support/AiFailure.php';
require __DIR__.'/../../app/Domain/Trends/InsightReaderDocument.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendResearch.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendArticleTemplate.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendSettings.php';
require __DIR__.'/../../app/Domain/DailyChallenge/Services/WorkspaceRules.php';
use App\Domain\AI\Support\AiFailure;
use App\Domain\Careers\Services\CareerTrendArticleTemplate as Template;
use App\Domain\Careers\Services\CareerTrendSettings as Settings;
function check(bool $ok, string $message): void { if (!$ok) throw new RuntimeException($message); echo "PASS: $message\n"; }
function reject(callable $fn, string $rule): void { try { $fn(); } catch (AiFailure $failure) { check(($failure->details['template_rule'] ?? '') === $rule, 'Rejected '.$rule); return; } throw new RuntimeException('Accepted invalid '.$rule); }
$settings = Settings::generationSettings(['prototype_template'=>true,'minimum_sources'=>'1','cover_enabled'=>false]);
check($settings['prototype_template'] && $settings['article_length']==='editorial', 'Legacy editorial snapshot retains original contract');
$legacy = Settings::generationSettings(['article_length'=>'brief','market'=>'Global','minimum_sources'=>'1']);
$retry = Settings::manualTemplateSettings($legacy, Settings::current(['template_body'=>'legacy']));
check($retry['editorial_template_version']===2 && $retry['prototype_template'] && $retry['article_length']==='editorial' && $retry['template_body']==='legacy', 'Manual retry upgrades retired template');
check($retry['market']==='Global' && $retry['minimum_sources']==='1' && !$legacy['prototype_template'], 'Retains evidence policy and original snapshot');
$source = ['id'=>'S1','publisher'=>'PMI','title'=>'Project delivery research','published_date'=>'2026-12-10','url'=>'https://pmi.org/research'];
$context = ['research_date'=>'2026-12-11','report_settings'=>$settings,'verified_sources'=>[['id'=>'S1','url'=>$source['url'],'publisher'=>'PMI','title'=>$source['title'],'published_at'=>'2026-12-10 00:00:00']]];
$paragraph = trim(str_repeat('Project delivery teams can use evidence to improve planning and communication across responsibilities. ',7));
$takeaway = trim(str_repeat('Planning and communication improve delivery when teams verify evidence before making commitments. ',3));
$article = ['title'=>'Communication and planning skills matter for modern project managers','summary'=>'Two recent sources discuss communication and planning skills for project managers, outlining practical ways that teams can improve coordination and make more informed decisions about delivery.', 'category'=>'Career Trends','article_type'=>'Trend Analysis','geography'=>['Global'],'language'=>'en','event_date'=>'2026-12-10','tags'=>['Planning','Communication','Delivery'],'sections'=>[
 ['kind'=>'opening','heading'=>null,'paragraphs'=>[$paragraph],'source_ids'=>['S1']],
 ['kind'=>'key_findings','heading'=>'Key opportunities and trends','paragraphs'=>[$paragraph,$paragraph],'source_ids'=>['S1']],
 ['kind'=>'why_it_matters','heading'=>'In-demand skills and competencies','paragraphs'=>[$paragraph,$takeaway],'source_ids'=>['S1']],
], 'sources'=>[$source],'image_brief'=>null,'image_alt'=>null];
$ready=['status'=>'ready','reason'=>null,'article'=>$article];
$draft=Template::prepare($ready,$context);
$blocks=explode("\n\n",$draft['body_markdown']);
check($draft['article_meta']['articleLength']==='editorial' && $blocks[$draft['article_meta']['keyTakeawayBlock']]===$takeaway, 'Valid editorial article and exact takeaway');
check(Template::revise($draft,$draft)===$draft,'Preserves template during editor round trip');
$bad=$ready; $bad['article']['sections'][2]['paragraphs']=[$paragraph]; reject(fn()=>Template::prepare($bad,$context),'key_takeaway');
$shortParagraph = trim(str_repeat('Project delivery teams can use evidence to improve planning and communication across responsibilities. ',2));
$bad=$ready; $bad['article']['sections'][0]['paragraphs']=[$shortParagraph];
$bad['article']['sections'][1]['paragraphs']=[$shortParagraph,$shortParagraph];
$bad['article']['sections'][2]['paragraphs']=[$shortParagraph,$takeaway];
$stale=$context; $stale['report_settings']['article_length']='brief';
reject(fn()=>Template::prepare($bad,$stale),'body_length');
$bad=$ready; $bad['article']['sections'][0]['paragraphs']=[$paragraph,$paragraph]; $bad['article']['sections'][1]['paragraphs']=[$paragraph,$paragraph,$paragraph,$paragraph]; reject(fn()=>Template::prepare($bad,$context),'body_length');
$bad=$ready; $bad['article']['sections'][1]['source_ids']=['S999']; reject(fn()=>Template::prepare($bad,$context),'section_citations');

$excluded = $context;
$excluded['report_settings']['excluded_topics'] = 'Communication';
reject(fn()=>Template::prepare($ready,$excluded),'excluded_topics');
$excluded['report_settings']['excluded_topics'] = 'communication skills';
$bad = $ready;
$bad['article']['sections'][1]['heading'] = 'Communication-skills development';
reject(fn()=>Template::prepare($bad,$excluded),'excluded_topics');
$excluded['report_settings']['excluded_topics'] = 'unrelated excluded topic';
check(Template::prepare($ready,$excluded)['title'] === $article['title'], 'Unrelated exclusions do not block the report');
$style = $context;
$style['report_settings']['cover_prompt'] = 'Saved editorial image style';
check(Template::prepare($ready,$style)['article_meta']['coverStyle'] === 'Saved editorial image style', 'Pin image style with admitted report');
