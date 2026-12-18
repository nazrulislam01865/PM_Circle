<?php
// Pure structured-output and editorial validation checks; no database or provider calls.
require __DIR__.'/../../app/Domain/AI/Support/AiFailure.php';
require __DIR__.'/../../app/Domain/Trends/InsightReaderDocument.php';
require __DIR__.'/../../app/Domain/AI/Services/AiFeatureCatalog.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendResearch.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendArticleTemplate.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendSettings.php';
use App\Domain\AI\Support\AiFailure;
use App\Domain\AI\Services\AiFeatureCatalog;
use App\Domain\Careers\Services\CareerTrendArticleTemplate as Template;
use App\Domain\Careers\Services\CareerTrendSettings as Settings;
$checks = 0;
function check(bool $ok, string $label): void { global $checks; if (!$ok) throw new RuntimeException($label); ++$checks; echo "PASS: $label\n"; }
function reject(callable $fn, string $label): void { try { $fn(); } catch (AiFailure) { check(true,$label); return; } check(false,$label); }
$settings = Settings::generationSettings(['minimum_sources'=>'1','cover_enabled'=>false,'article_type'=>'Trend Analysis']);
$source = ['id'=>'S1','publisher'=>'PMI','title'=>'Project delivery research','published_date'=>'2026-12-10','url'=>'https://pmi.org/research'];
$context = ['research_date'=>'2026-12-11','report_settings'=>$settings,'verified_sources'=>[['id'=>'S1','url'=>$source['url'],'title'=>$source['title'],'published_at'=>'2026-12-10 00:00:00']]];
$paragraph = trim(str_repeat('Project delivery teams can use evidence to improve planning and communication across responsibilities. ',5));
$article = ['title'=>'Communication and planning skills matter for modern project managers','summary'=>'Two recent sources discuss communication and planning skills for project managers, outlining practical ways that teams can improve coordination and make more informed decisions about delivery.', 'category'=>'Career Trends','article_type'=>'Trend Analysis','geography'=>['Global'],'language'=>'en','event_date'=>'2026-12-10','tags'=>['Planning','Communication','Delivery'],'sections'=>[
 ['kind'=>'opening','heading'=>null,'paragraphs'=>[$paragraph],'source_ids'=>['S1']],
 ['kind'=>'key_findings','heading'=>'Key findings','paragraphs'=>[$paragraph,$paragraph],'source_ids'=>['S1']],
 ['kind'=>'why_it_matters','heading'=>'Career implications','paragraphs'=>[$paragraph],'source_ids'=>['S1']],
], 'sources'=>[$source],'image_brief'=>null,'image_alt'=>null];
$catalog = new AiFeatureCatalog();
$ready = ['status'=>'ready','reason'=>null,'article'=>$article];
$prepare = fn ($result,$ctx=null) => Template::prepare($catalog->validate('trend_draft',$result,null,4),$ctx ?? $context);
$draft = $prepare($ready);
check($draft['article_meta']['readMinutes']===2,'260 body words: 130 wpm');
check($draft['article_meta']['category']==='Career Trends' && $draft['article_meta']['articleSources'][0]===$source,'Category and source metadata retained');
check(str_contains($draft['body_markdown'],'[S1](<https://pmi.org/research>)'),'Inline citation retains supplied URL');
check(Template::revise($draft,$draft)===$draft,'Unchanged editor round-trip preserves metadata');
foreach (['title'=>'Too short','summary'=>'Too short','tags'=>['A','A','C'],'category'=>'Wrong category','article_type'=>'News Update','event_date'=>'2020-01-01','language'=>'bn','sections'=>array_slice($article['sections'],0,2),'geography'=>[]] as $key=>$bad) {
 reject(fn()=>$prepare(array_replace($ready,['article'=>array_replace($article,[$key=>$bad])])),"Reject invalid $key");
}
$bad=$ready; $bad['article']['sections'][1]['source_ids']=['S999']; reject(fn()=>$prepare($bad),'Reject unknown citation');
$bad=$ready; $bad['article']['sources'][0]['url']='https://pmi.org/fake'; reject(fn()=>$prepare($bad),'Reject invented URL');
$bad=$ready; $bad['article']['sources'][0]['title']='Invented title'; reject(fn()=>$prepare($bad),'Reject mismatched source title');
$bad=$ready; $bad['article']['sources'][0]['published_date']='2026-12-09'; reject(fn()=>$prepare($bad),'Reject mismatched source date');
$bad=$context; $bad['verified_sources'][0]['published_at']=null; reject(fn()=>$prepare($ready,$bad),'Reject index-only date');
$bad=$context; $bad['report_settings']['lookback_days']='0'; reject(fn()=>$prepare($ready,$bad),'Reject stale article');
$bad=$ready; $bad['article']['sections'][0]['paragraphs']=['Short prose.']; reject(fn()=>$prepare($bad),'Reject insufficient body words');
$bad=$draft; $bad['body_markdown']=str_replace('[S1]','[S2]',$bad['body_markdown']); reject(fn()=>Template::revise($bad,$draft),'Reject citation changes during editing');
foreach (['no_publish','needs_review'] as $status) check($prepare(['status'=>$status,'reason'=>'Insufficient evidence','article'=>null])['editorial_decision']===$status,"Valid $status is editorial decision");
reject(fn()=>$prepare(['status'=>'no_publish','reason'=>null,'article'=>null]),'Require decision reason');
check($catalog->validate('trend_draft',$ready+['quality'=>['accuracy'=>18,'credibility'=>18,'relevance'=>18,'originality'=>18,'usefulness'=>18,'notes'=>'Checked']],null,5)['article']===$article,'Quality-enabled structured schema');
check($catalog->validate('trend_draft',['title'=>'Legacy title','summary'=>'Legacy summary','body_markdown'=>'Legacy text','source_urls'=>[$source['url']]],null,1)['title']==='Legacy title','Legacy request schema remains readable');
check(array_diff(Template::REQUIRED,Settings::normalize(['sections'=>['actions']])['sections'])===[],'Required sections survive legacy settings');
// Section settings remain individually editable and are sent to the existing writer.
$custom = [];
foreach (Settings::SECTION_GUIDANCE as $key => $default) $custom[$key] = 'Custom '.$key;
$normalized = Settings::generationSettings(Settings::current($custom));
foreach ($custom as $key => $value) check($normalized[$key] === $value && str_contains(Template::instructions($normalized), $key), 'Configured '.$key.' reaches the writer');
$bad = $ready; [$bad['article']['sections'][1],$bad['article']['sections'][2]] = [$bad['article']['sections'][2],$bad['article']['sections'][1]]; reject(fn()=>$prepare($bad),'Reject incorrect article section order');
$bad = $ready; $bad['article']['sections'][1]['heading']=''; reject(fn()=>$prepare($bad),'Reject blank section headings');
$bad = $ready; $bad['article']['sections'][]=['kind'=>'next_steps','heading'=>'Next steps','paragraphs'=>['Use a practical delivery plan.'],'source_ids'=>['S1']];
$disabled = $context; $disabled['report_settings']['sections']=Template::REQUIRED; reject(fn()=>$prepare($bad,$disabled),'Reject disabled optional section');
$withCover=$context; $withCover['report_settings']['cover_enabled']=true; reject(fn()=>$prepare($ready,$withCover),'Require brief and alt text when cover enabled');
$clock=new DateTimeImmutable('2026-12-11T10:00:00+06:00');
check(Template::earliestDate(['article_type'=>'News Update','lookback_days'=>3],$clock)==='2026-12-09','Conservative rolling 72-hour date-only boundary');
check(Template::earliestDate(['article_type'=>'Research Insight','lookback_days'=>365,'evergreen_override'=>true],$clock)==='0001-01-01','Explicit research evergreen override');
$meta=['articleType'=>'News Update','lookbackDays'=>3,'timezone'=>'Asia/Dhaka','eventDate'=>'2026-12-10','articleSources'=>[['published_date'=>'2026-12-10']]];
Template::assertFreshForRelease($meta,$clock); check(true,'Fresh news release allowed');
reject(fn()=>Template::assertFreshForRelease($meta,$clock->modify('+5 days')),'Reject stale news at release');
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendSchedule.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendGeneration.php';
check(count(App\Domain\Careers\Services\CareerTrendSchedule::slots(['frequency'=>'daily','articles_per_day'=>3],$clock))===3,'Three daily slots');
check(App\Domain\Careers\Services\CareerTrendSchedule::slots(['frequency'=>'weekly','articles_per_day'=>3],$clock)===['trend-scheduled:2026-12-11'],'Preserve existing weekly slot');
$retry=['research_retry'=>true,'research_attempts'=>3];
check(App\Domain\Careers\Services\CareerTrendGeneration::canCorrect($retry,3,'INVALID_AI_RESPONSE',true),'One configured fallback after three attempts');
check(!App\Domain\Careers\Services\CareerTrendGeneration::canCorrect($retry,4,'INVALID_AI_RESPONSE',true),'No fifth automatic attempt');
check(!App\Domain\Careers\Services\CareerTrendGeneration::canCorrect($retry,1,'TREND_NO_PUBLISH',true),'Editorial skip is not retried');
// Corrective retries receive a safe, precise rule, not raw generated text.
foreach (['title' => ['Short title', 'headline'], 'summary' => ['Short summary', 'summary'], 'tags' => [['A','A','B'], 'geography_tags']] as $field => [$value, $rule]) {
    $bad = $ready; $bad['article'][$field] = $value;
    try { $prepare($bad); check(false, 'Reject '.$rule); }
    catch (AiFailure $e) {
        check($e->safeCode === 'TREND_TEMPLATE_MISMATCH' && ($e->details['template_rule'] ?? null) === $rule, 'Identify exact '.$rule.' failure');
        $diagnostics = json_decode(App\Domain\Careers\Services\CareerTrendGeneration::diagnostics($e->details, (object)['max_output_tokens' => 4096], $e->safeCode), true);
        check($diagnostics['template_rule'] === $rule && str_contains(App\Domain\Careers\Services\CareerTrendGeneration::corrective($e->safeCode, $rule), $diagnostics['template_feedback']), 'Feed safe '.$rule.' correction into retry');
    }
}
$unknown = json_decode(App\Domain\Careers\Services\CareerTrendGeneration::diagnostics(['template_rule' => 'untrusted raw text'], (object)['max_output_tokens'=>4096], 'TREND_TEMPLATE_MISMATCH'), true);
check(!isset($unknown['template_rule'], $unknown['template_feedback']), 'Do not retain unknown diagnostic text');
// Provider schema is narrowed to the already-researched evidence without another AI request.
$schemaContext = $context;
$schemaContext['report_settings']['categories'] = ['Career Trends'];
$schemaContext['report_settings']['sections'] = Template::REQUIRED;
$schemaContext['verified_sources'][0]['publisher'] = 'PMI';
$schema = Template::constrainSchema(Template::schema(false), $schemaContext);
$fields = $schema['properties']['article']['properties'];
check($schema['properties']['status']['enum'] === ['ready','needs_review','no_publish'], 'Structured status enum');
check($fields['category']['enum'] === ['Career Trends'] && $fields['article_type']['enum'] === ['Trend Analysis'] && $fields['language']['enum'] === ['en'], 'Configured category, type and language constrained');
check($fields['sections']['items']['properties']['kind']['enum'] === ['opening','key_findings','why_it_matters'], 'Disabled optional sections excluded from writer schema');
check($fields['sections']['items']['properties']['source_ids']['items']['enum'] === ['S1'], 'Citation IDs constrained to supplied evidence');
$sourceFields=$fields['sources']['items']['properties'];
check($sourceFields['id']['enum'] === ['S1'] && $sourceFields['url']['enum'] === [$source['url']] && $sourceFields['publisher']['enum'] === ['PMI'] && $sourceFields['title']['enum'] === [$source['title']] && $sourceFields['published_date']['enum'] === ['2026-12-10'], 'Source metadata constrained to supplied evidence');
check(Template::constrainSchema(Template::schema(false), []) === Template::schema(false), 'Connection diagnostic and legacy request without evidence not constrained');
$bad=$ready; $bad['article']['sections'][1]['source_ids']=['S999'];
try { $prepare($bad); check(false,'Unverified citation rejected'); }
catch (AiFailure $e) { $d=json_decode(App\Domain\Careers\Services\CareerTrendGeneration::diagnostics($e->details,(object)['max_output_tokens'=>4096],$e->safeCode),true); check($d['template_rule']==='section_citations' && str_contains(App\Domain\Careers\Services\CareerTrendGeneration::corrective($e->safeCode,$d['template_rule']),$d['template_feedback']), 'Source mismatch reason retained for existing retry'); }
$bad=$ready; foreach ($bad['article']['sections'] as &$section) $section['paragraphs']=array_fill(0,count($section['paragraphs']),'Short text.'); unset($section);
try { $prepare($bad); check(false,'Short body rejected'); }
catch (AiFailure $e) { $d=json_decode(App\Domain\Careers\Services\CareerTrendGeneration::diagnostics($e->details,(object)['max_output_tokens'=>4096],$e->safeCode),true); check($d['template_rule']==='body_length' && $d['observed_words']===8,'Observed body word count retained without raw text'); }
echo "$checks checks passed\n";
