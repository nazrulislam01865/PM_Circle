<?php

require __DIR__.'/../../app/Domain/AI/Support/AiFailure.php';
require __DIR__.'/../../app/Domain/AI/Services/EditorialHistory.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendArticleTemplate.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendSettings.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendGeneration.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendResearch.php';
require __DIR__.'/../../app/Domain/Careers/Services/InsightFeedIngestion.php';
require __DIR__.'/../../app/Domain/DailyChallenge/Services/WorkspaceRules.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendTopicRotation.php';

use App\Domain\AI\Services\EditorialHistory;
use App\Domain\AI\Support\AiFailure;
use App\Domain\Careers\Services\CareerTrendSettings as Settings;
use App\Domain\Careers\Services\CareerTrendTopicRotation as Rotation;
use App\Domain\Careers\Services\InsightFeedIngestion as Feed;

$count=0;
function check(bool $ok,string $label): void { global $count; if (!$ok) throw new RuntimeException($label); ++$count; echo "PASS: $label\n"; }
$custom=Settings::current(['prototype_template'=>true,'market'=>'Bangladesh','target_levels'=>['senior_pm'],'excluded_domains'=>'outside.example','preferred_domains'=>'pmi.org','automatic_research'=>false,'template_title'=>'Custom headline','template_tone'=>'Custom tone','template_opening'=>'Custom opening','template_image'=>'Custom cover brief','quality_instructions'=>'Custom assessment','report_guidance'=>'Custom report direction','cover_prompt'=>'Custom cover style','topics'=>['job_demand','AI governance']]);
check($custom['market']==='Global' && $custom['automatic_research'],'World research regardless of legacy market/toggle');
check(!isset($custom['target_levels']) && !isset($custom['excluded_domains']),'Legacy job levels and excluded publishers retired');
check($custom['preferred_domains']==='pmi.org','Saved publishers preserved as suggestions');
check($custom['topics']===['PM job demand','AI governance'],'Legacy topic values remain usable');
foreach (['template_title'=>'Custom headline','template_tone'=>'Custom tone','template_image'=>'Custom cover brief','quality_instructions'=>'Custom assessment','report_guidance'=>'Custom report direction','cover_prompt'=>'Custom cover style'] as $key=>$value) check(Settings::generationSettings($custom)[$key]===$value,"Saved $key reaches generation");
check(str_contains($custom['template_article_body'], 'Custom opening') && !isset($custom['template_opening']), 'Legacy opening guidance retained in unified body');
check(in_array('template_image',Settings::sectionFields('ai'),true) && !in_array('quality_rubric',Settings::sectionFields('ai'),true),'Image guidance persists without custom assessment rubric');
check(Feed::allowedUrl('https://outside.example/feed.xml',$custom),'RSS not constrained by optional publisher suggestions');
check(!Feed::allowedUrl('http://outside.example/feed.xml',$custom),'HTTPS restriction retained');
check(!Feed::allowedUrl('https://user@outside.example/feed.xml',$custom),'URL credentials rejected');
check(!isset(Settings::normalize(['quality_rubric'=>['accuracy'=>['max_points'=>100]]])['quality_rubric']),'Legacy custom rubric ignored');
$editorial=Settings::generationSettings(Settings::current(['prototype_template'=>true,'template_body'=>'Saved editorial prompt','primary_category'=>'AI & Technology','preferred_tags'=>'AI, Delivery','article_type'=>'Research Insight','history_days'=>'60','cover_enabled'=>false,'cover_size'=>'1536x960']));
foreach (['template_body'=>'Saved editorial prompt','preferred_tags'=>'AI, Delivery','article_type'=>'Research Insight','history_days'=>'60','cover_enabled'=>false] as $key=>$value) check($editorial[$key]===$value,"Preserve $key for generation");
check(!isset($editorial['cover_size']) && !in_array('cover_size',Settings::sectionFields('ai'),true),'Legacy cover override retired');
check(!str_contains(Settings::defaults()['template_image'],'16:10'),'Default cover guidance is ratio-neutral');
check(Settings::normalize(['template_image'=>'Provide a subject-specific 16:10 editorial illustration brief and meaningful alt text. No misleading charts, fake logos or fabricated documentary imagery.'])['template_image']===Settings::SECTION_GUIDANCE['template_image'],'Old built-in cover guidance upgraded');
check(!isset($editorial['primary_category']) && $editorial['categories']===\App\Domain\Careers\Services\CareerTrendArticleTemplate::CATEGORIES,'Old fixed category ignored; all approved categories available');
if (function_exists('mb_strtolower')) {
    $keywords = array_map(fn ($n) => 'Keyword '.$n, range(1, Settings::MAX_ROTATION_ENTRIES));
    $topics = array_map(fn ($n) => 'Topic '.$n, range(1, Settings::MAX_ROTATION_ENTRIES));
    $largePool = Settings::current(['keywords'=>implode(', ', $keywords), 'topics'=>$topics]);
    check(Settings::MAX_ROTATION_ENTRIES === 200 && Settings::keywords($largePool) === $keywords, 'All 200 distinct keywords retained');
    check(Rotation::pool($largePool) === [...$keywords, ...$topics], 'All 200 enabled topics and 200 keywords eligible for rotation');
    $reserved = array_map([Rotation::class, 'key'], array_slice(Rotation::pool($largePool), 0, -1));
    check(Rotation::choose($largePool, 'large-pool', $reserved)['rotation_topic'] === 'Topic 200', 'Last configured entry is eligible for generation');
    $settings=Settings::current(['topics'=>['Risk management','AI governance'],'keywords'=>'Delivery','beginner'=>100,'intermediate'=>0,'advanced'=>0]);
    $picked=Rotation::choose($settings,'trend:check',[]);
    check($picked['rotation_depth']==='Beginner','Depth follows configured mix');
    $next=Rotation::choose($settings,'trend:check',[Rotation::key($picked['rotation_topic'])]);
    check($next['rotation_topic']!==$picked['rotation_topic'],'Reserved topic excluded');
    try { Rotation::choose($settings,'trend:check',array_map([Rotation::class,'key'],Rotation::pool($settings))); check(false,'All topics cooling'); } catch (AiFailure $e) {check($e->safeCode==='TOPIC_COOLDOWN','All topics cooling');}
    check(EditorialHistory::trendMatch(['title'=>'project delivery planning systems','summary'=>'Other finding'],['title'=>'project delivery planning methods','summary'=>'Earlier story'],60)===['title'],'Configured similarity threshold catches near-duplicate');
} else echo "SKIP: rotation and similarity checks require PHP mbstring.\n";
echo "$count checks passed\n";
