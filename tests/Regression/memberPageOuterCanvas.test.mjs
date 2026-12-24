import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../../'+f,import.meta.url),'utf8');
test('shared authenticated page roots inherit the established Certificates canvas without new card framing',()=>{
  for (const f of ['GrowthLayout','PublicLayout']) assert.match(read('resources/js/layouts/pm/'+f+'.tsx'),/pm-member-page-surface/);
  const css=read('resources/css/pm-member-body.css').split('/* Match the Certificates workspace:')[1];
  assert.ok(css);
  assert.match(css,/\.pm-app\.pm-member-sidebar-layout \.pm-dash-workspace[\s\S]*background-color: var\(--pm-member-canvas\)/);
  assert.match(css,/\.pm-dash-body,\.pm-member-growth-content,\.pm-member-page-surface[\s\S]*background: transparent/);
  for(const cls of ['pm-course-reference','pm-learn-v3','pm-course-catalog','pm-profile-page','pm-resume-workspace','pm-ai-usage.au-page','pm-account-page']) assert.ok(css.includes('.'+cls),cls);
  assert.doesNotMatch(css,/\.pm-course-workspace-panel|\.co-cert-print|\.co-reading|\.career-panel|\.pm-exam-taking|\.pm-launch-card|\.pm-admin/);
});

test('authenticated sample and contact reset only their outer canvas, not their working panels', () => {
  const css = read('resources/css/pm-member-body.css').split('/* Match the Certificates workspace:')[1];
  const sample = read('resources/js/pages/exam/MemberSample.tsx');
  const contact = read('resources/js/pages/public/Support.tsx');
  const pub = read('resources/js/layouts/pm/PublicLayout.tsx');
  assert.match(sample, /<MemberDashboardLayout[^>]*><Head[^>]*\/><div className="pm-pmp-public-page">/);
  assert.match(contact, /<PublicLayout siteLayout active="\/contact"[^>]*>[\s\S]*?<div className="pm-contact-page">/);
  assert.match(pub, /if \(auth\?\.user && !auth\.user\.is_admin && memberShell[\s\S]*?className=\{`pm-member-public-content pm-member-page-surface/);
  assert.match(css,/\.pm-app\.pm-member-sidebar-layout :is\(\.pm-dash-body,\.pm-member-page-surface\) > :is\([^)]*\.pm-contact-page,\.pm-pmp-public-page[^)]*\)[^{]*\{\s*background: transparent;/);
  assert.match(css,/\.pm-app\.pm-member-sidebar-layout \.pm-dash-body > \.pm-pmp-public-page \{\s*padding-block-start: 0;/);
  assert.doesNotMatch(css,/\.pm-contact-card|\.pm-pmp-public-exam-preview|\.pm-exam-taking/);
});

test('member headings share the plain rail without redesigning public pages or inner panels', () => {
  const css = read('resources/css/pm-member-body.css').split('/* Match the plain Certificates heading rail')[1];
  assert.ok(css);
  assert.match(css, /\.pm-app\.pm-member-sidebar-layout \.pm-member-page-surface > \.pm-contact-page > \.pm-contact-container \{\s*padding-block-start: 0;/);
  assert.match(css, /\.pm-app\.pm-member-sidebar-layout \.pm-member-page-surface\.pm-saved-posts-route > \.intro \{\s*padding-block-start: 0;/);
  const posts = read('resources/js/pages/community/SavedPosts.tsx');
  assert.match(posts, /<div className="intro"><h1>Saved posts<\/h1><p>[^<]+<\/p><Link className="link pm-saved-posts-parent-link" href=\{url\('\/dashboard\?growth=saved'\)\}>My Growth \/ Saved<\/Link>/);
  assert.match(css, /\.pm-app\.pm-member-sidebar-layout \.pm-dash-body :is\(\s*\.pm-resume-workspace\.pm-career-surface > \.pm-resume-builder,[^)]*\) > \.career-hero \{\s*background: transparent;\s*border: 0;[^}]*padding: 0;/);
  assert.match(css, /\.pm-app\.pm-member-sidebar-layout \.pm-dash-body:has\(\.pm-member-page-surface > #explore-ai-top\) \{\s*background: transparent;/);
  assert.match(css, /\.pm-app\.pm-member-sidebar-layout \.pm-member-page-surface > #explore-ai-top\.pm-ai-overview\.aip-page \{[^}]*width: 100%;[^}]*padding-inline: 0;[^}]*background: transparent;/);
  assert.match(css, /\.pm-app\.pm-member-sidebar-layout \.pm-member-page-surface > #explore-ai-top\.pm-ai-overview\.aip-page > \.aip-hero \{\s*background: transparent;[^}]*padding: 0;[^}]*min-height: 0;/);
  assert.doesNotMatch(css,/\.pm-contact-card|\.career-panel|\.career-editor|\.aip-motif|\.aip-card|\.pm-admin|\.pm-guest-public-shell/);
});
