<?php
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendArticleTemplate.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendSettings.php';
require __DIR__.'/../../app/Domain/AI/Services/EditorialHistory.php';
use App\Domain\Careers\Services\CareerTrendSettings as Settings;
use App\Domain\AI\Services\EditorialHistory;
$checks = 0;
function check(bool $ok, string $label): void {
    global $checks;
    if (! $ok) { fwrite(STDERR, "FAIL: $label\n"); exit(1); }
    ++$checks; echo "PASS: $label\n";
}
$legacy = ['language'=>'Bangla','title_pattern'=>'PM Career Trends | {publication_date}','unique_titles'=>true,'minimum_sources'=>'2'];
$normalized = Settings::normalize($legacy);
check($normalized['language']==='English','Legacy language is forced to English');
check(!isset(Settings::OPTIONS['language']),'Language is no longer an editable option');
check($normalized['minimum_sources']==='2','Other settings are preserved');
check(filledTitle($normalized),'Legacy settings get a default title guideline');
$guidance = 'Write an evidence-led headline for the selected market.';
$unique = Settings::generationSettings($legacy + ['template_title'=>$guidance]);
check($unique['template_title']===$guidance,'Custom title guidance reaches the generation settings');
check(!array_key_exists('title_pattern',$unique),'Unique mode never sends a competing legacy pattern');
check($unique['language']==='English','Unique generation is English');
$fixed = Settings::generationSettings(array_replace($legacy,['unique_titles'=>false,'title_pattern'=>'Custom | {week_start}']));
check(!isset($fixed['title_pattern']),'Legacy fixed title mode cannot override editorial headline');
check($fixed['language']==='English','Fixed generation is English');
check(Settings::normalize($unique)['title_pattern']===Settings::defaults()['title_pattern'],'Saved legacy pattern can be reconstructed without a schema change');
if (!function_exists('mb_strtolower')) {
    echo "$checks checks passed; 4 duplicate-comparison checks skipped (PHP mbstring unavailable).\n";
    exit(0);
}
check(EditorialHistory::trendMatch(['title'=>'PM Career Trends | 2026-12-10','summary'=>'New hiring evidence'],['title'=>'PM CAREER TRENDS - 2026-12-10','summary'=>'Earlier evidence'])===['title'],'A repeated headline is reported separately');
check(EditorialHistory::trendMatch(['title'=>'Distinct title','summary'=>'Same finding'],['title'=>'Old title','summary'=>'SAME FINDING.'])===['summary'],'A repeated summary is reported separately');
check(EditorialHistory::trendMatch(['title'=>'Distinct title','summary'=>'New finding'],['title'=>'Old title','summary'=>'Old finding'])===[],'Distinct content has no blocker');
check(EditorialHistory::trendMatch(['title'=>'Same title','summary'=>'Same finding'],['title'=>'Same title','summary'=>'Same finding'])===['title','summary'],'Both duplicate fields are reported');
function filledTitle(array $settings): bool {return is_string($settings['template_title']) && trim($settings['template_title'])!=='';}
echo "$checks checks passed\n";
