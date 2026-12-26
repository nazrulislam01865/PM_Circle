import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL('../../' + path,import.meta.url),'utf8');
const header = read('resources/js/components/home/v2/HomeHeader.tsx');
const css = read('resources/css/pm-prototype-guest-menu.css');

test('guest mobile bar offers prototype destinations and honors page visibility', () => {
  assert.match(header,/const mobilePrimary = \[\s*\.\.\.links,\s*\{ href: '\/learning'/);
  assert.match(header,/href: '\/explore-ai', label: 'AI at PMwaypoint', short: 'AI'/);
  assert.match(header,/\.filter\(item => available\(item\.href\)\)/);
  assert.match(header,/<MobileNavigationRail [^\n]*moreId=\{moreId\}/);
  assert.match(header,/current: pathnameCurrent\(href\)/);
  assert.match(read('resources/js/components/pm/MobileNavigationRail.tsx'),/className=\{`pmw-bottom pm-prototype-guest-rail/);
  assert.match(css,/@media\(max-width:800px\)/);
  assert.match(css,/var\(--pmw-menu-rail-height\)/);
  assert.match(read('resources/css/pm-design-tokens.css'),/--pmw-menu-rail-height:\s*3\.875rem;/);
  assert.match(css,/space-around/);
});

test('More opens an accessible dismissible menu without scrolling the page', () => {
  const modal=read('resources/js/components/pm/PublicExploreDialog.tsx');
  assert.match(header,/<PublicExploreDialog id=\{moreId\}/);
  assert.match(modal,/el\.showModal\(\)/);
  assert.match(modal,/<dialog ref=\{ref\}.*?aria-labelledby=/);
  assert.match(modal,/focus\(\{preventScroll:true\}\)/);
  assert.doesNotMatch(modal,/window\.scrollTo\(0,0\)/);
  assert.match(modal,/onCancel=.*?onClose\(\)/);
  assert.match(modal,/onClick=\{onClose\}/);
});
