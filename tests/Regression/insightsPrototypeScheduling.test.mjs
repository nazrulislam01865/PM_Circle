import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publishingPreview} from '../../resources/js/components/admin/career-trends/schedule.ts';
const read=f=>readFileSync(new URL(`../../${f}`,import.meta.url),'utf8');
const page=read('resources/js/pages/admin/CareerTrendSettings.tsx');
test('prototype fields are primary, not the retired section prompt editor',()=>{
  for(const field of ['Data Source & Crawler Configuration','Automatic Web Crawling & RSS Feeds','Crawl Frequency (RSS)','System Prompt / Editorial Instruction','Taxonomy & Tagging Rules','Image Prompting Rule','Test Prompt Generation','Publishing & Scheduling','Generation mode','Days of the week']) assert.ok(page.includes(field),field);
  assert.doesNotMatch(page,/sectionGuidance\.map/);
  assert.match(page,/aria-pressed=\{form\.data\.publish_days\.includes/);
  assert.match(page,/queueInsightDraft\(testSlot\)/);
  assert.match(page,/router\.visit\(applicationUrl\(insightReviewListPath\)/);
});
test('weekly preview respects multiple selected weekdays and times',()=>{
  const r=publishingPreview({frequency:'weekly',timezone:'Asia/Dhaka',publish_day:'0',publish_time:'09:00',lead_hours:'12',publish_days:['1','3'],publish_times:['18:00','09:00']},new Date('2026-12-14T01:00:00Z'));
  assert.equal(r.publicationDate,'2026-12-16');
  assert.equal(r.publish,'Wed, 16 Dec · 9:00 AM');
});
test('scheduler has batch slot lookup and RSS job dispatch guarded by cadence',()=>{
  const command=read('app/Console/Commands/PrepareCareerTrends.php');
  assert.match(command,/CareerTrendSchedule::dueSlots/);
  assert.match(command,/whereIn\('slot_key', \$slots\)/);
  assert.match(command,/Cache::add\(\$key/);
  assert.match(command,/IngestInsightFeeds::dispatch/);
});
test('review uses actual stored date, checklist and existing publication gate',()=>{
  const controller=read('app/Http/Controllers/Admin/AI/AiEditorialController.php');
  assert.match(controller,/required_if:publication_mode,schedule/);
  assert.match(controller,/editorial_checks/);
  assert.match(controller,/releaseTrendNow: true/);
  const template=read('app/Domain/Careers/Services/CareerTrendArticleTemplate.php');
  assert.match(template,/keyTakeawayBlock/);
  assert.match(template,/self::words\(\$paragraph\) >= 25/);
});
