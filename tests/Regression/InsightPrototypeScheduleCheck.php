<?php

require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendArticleTemplate.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendSettings.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendSchedule.php';
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendResearch.php';
require __DIR__.'/../../app/Domain/Careers/Services/InsightFeedIngestion.php';

use App\Domain\Careers\Services\CareerTrendSettings as Settings;
use App\Domain\Careers\Services\CareerTrendSchedule as Schedule;
use App\Domain\Careers\Services\InsightFeedIngestion as Feed;

function check(bool $value, string $message): void {
    if (! $value) throw new RuntimeException($message);
    echo "PASS: $message\n";
}
$base = ['custom_schedule'=>true,'frequency'=>'weekly','timezone'=>'Asia/Dhaka','lead_hours'=>'48','publish_days'=>['1','3'],'publish_times'=>['18:00','09:00']];
$slots=Schedule::dueSlots($base,new DateTimeImmutable('2026-12-14 08:00:00 Asia/Dhaka'));
check(array_keys($slots)===['trend-scheduled:2026-12-14','trend-scheduled:2026-12-14:2'],'weekly multi-time slots sorted with stable identities');
check(array_map(fn($d)=>$d->format('H:i'),array_values($slots))===['09:00','18:00'],'distinct selected times');
$slots=Schedule::dueSlots($base,new DateTimeImmutable('2026-12-14 19:00:00 Asia/Dhaka'));
check(array_keys($slots)===['trend-scheduled:2026-12-16','trend-scheduled:2026-12-16:2'],'weekly selected weekdays across lead window');
$slots=Schedule::dueSlots(array_replace($base,['frequency'=>'daily','lead_hours'=>'12','publish_times'=>['09:00']]),new DateTimeImmutable('2026-12-14 08:00:00 Asia/Dhaka'));
check(array_keys($slots)===['trend-scheduled:2026-12-14'],'daily single mode');
$slots=Schedule::dueSlots(array_replace($base,['frequency'=>'daily','lead_hours'=>'12']),new DateTimeImmutable('2026-12-14 09:00:00 Asia/Dhaka'));
check(array_keys($slots)===['trend-scheduled:2026-12-14:2'],'expired slot not regenerated');
$legacy=Settings::normalize(['frequency'=>'daily','articles_per_day'=>'3','publish_time'=>'09:00','timezone'=>'Asia/Dhaka','lead_hours'=>'12']);
check(count(Schedule::dueSlots($legacy,new DateTimeImmutable('2026-12-14 08:00:00 Asia/Dhaka')))===3,'legacy settings preserve existing batch schedule');
$current=Settings::current(['template_body'=>'old custom prompt']);
check($current['article_length']==='editorial' && $current['template_body']==='old custom prompt' && $current['prototype_template'],'new generation preserves custom prompt while upgrading structure');
check(!Settings::normalize([])['prototype_template'],'old request snapshot unchanged');
check(!in_array('publish_times',Settings::sectionFields('content'),true),'source settings do not overwrite schedule');
check(!in_array('template_body',Settings::sectionFields('schedule'),true),'schedule settings do not overwrite prompt');
$policy=['preferred_domains'=>'example.com','excluded_domains'=>'private.example.com','rss_urls'=>"https://example.com/feed\nhttps://private.example.com/rss\nhttps://example.com/feed"];
check(Feed::allowedUrl('https://news.example.com/rss',$policy),'allow explicitly configured publisher subdomain');
check(Feed::allowedUrl('https://private.example.com/rss',$policy),'legacy publisher exclusion no longer restricts global research');
check(Feed::allowedUrl('https://evil-example.com/feed',$policy),'permit additional publishers outside suggestions');
check(!Feed::allowedUrl('http://example.com/feed',$policy),'deny insecure HTTP');
check(!Feed::allowedUrl('https://example.com:8443/feed',$policy),'deny non-default ports');
check(!Feed::allowedUrl('https://127.0.0.1/feed',$policy),'deny IP literal');
check(!Feed::allowedUrl('https://example.com@evil.com/feed',$policy),'deny URL credentials');
check(count(Feed::keys($policy))===2,'deduplicate feed identities without publisher restrictions');
check(in_array('generation_mode',Settings::sectionFields('ai'),true) && in_array('publish_times',Settings::sectionFields('ai'),true),'AI configuration owns schedule fields');
check(!in_array('publishing_mode',Settings::sectionFields('content'),true),'source configuration does not update publishing policy');

check(Settings::current([])['template_body']===Settings::PROTOTYPE_PROMPT,'New installations receive the approved default prompt');
