import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { memberSidebarGroups, memberSidebarActive } from '../../resources/js/components/dashboard/memberSidebarNavigation.ts';
import { memberBreadcrumbs } from '../../resources/js/components/dashboard/memberBreadcrumbs.ts';
import { privateResumeSections, resumeSections } from '../../resources/js/components/profile/resumeFieldSchema.ts';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
test('member trends is discoverable and uses the active sidebar and member shell', () => {
 const links = memberSidebarGroups.find(g => g.title === 'Profile & career').items;
 assert.ok(links.some(i => i.id === 'trends' && i.href === '/pm-trends'));
 assert.equal(memberSidebarActive('/pm-trends'), 'trends');
 assert.equal(memberSidebarActive('/pm-trends/example'), 'trends');
 assert.equal(memberBreadcrumbs('/pm-trends/example', {}).find(i => i.label === 'Career Trends').href, '/pm-trends');
 for(const file of ['Index','Show']) assert.match(read(`resources/js/pages/trends/${file}.tsx`), /<MemberDashboardLayout dashboard=\{memberShell\}>/);
 assert.match(read('resources/js/components/dashboard/DashboardSidebar.tsx'), /available\(item.href\)/);
});
test('extended CV sections are private, optional and included in exports', () => {
 const extra = ['publications','competitions','leadership','references','additional'];
 for (const id of extra) {
  assert.ok(privateResumeSections.some(s => s.id === id));
  assert.ok(!resumeSections.some(s => s.id === id));
  assert.ok(read('app/Domain/Identity/Services/ResumeExport.php').includes(`'${id}' =>`));
 }
 assert.match(read('app/Domain/Identity/Services/ResumeDocument.php'), /array_diff\(array_keys\(self::SECTIONS\), self::EXTRA_SECTIONS\)/);
 assert.match(read('resources/js/pages/account/ResumeAssistant.tsx'), /rows=\{cv\[section.id\]\?\?\[\]\}/);
 assert.match(read('resources/js/components/profile/ResumeDraftPreview.tsx'), /privateResumeSections/);
});
test('identity errors use the matching editor field', () => {
 const sync = read('app/Domain/Identity/Services/ResumeProfileSync.php');
 assert.match(sync, /\['degree', 'job_title'\], true\) \? 'subtitle' : 'title'/);
 assert.match(sync, /\$path\.'\.'\.\$field/);
});
