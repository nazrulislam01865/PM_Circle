import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const styles=readFileSync(new URL('../../resources/css/pm-member-body.css', import.meta.url),'utf8');
const list=readFileSync(new URL('../../resources/js/pages/scenarios/Index.tsx', import.meta.url),'utf8');
const detail=readFileSync(new URL('../../resources/js/pages/scenarios/Show.tsx', import.meta.url),'utf8');

test('signed-in feature card retains the central colored surface and readable text', () => {
    assert.match(list, /className="feature card"/);
    assert.match(styles, /\.pm-app\.pm-member-sidebar-layout \.pm-dash-body \.growth-ui \.gc-page \.feature\.card\s*\{[^}]*background-color:\s*var\(--pmw-primary-fill\)[^}]*color:\s*var\(--pmw-on-fill\)/s);
    assert.match(styles, /\.gc-page \.feature\.card :is\(h2,p,\.tag\)\s*\{\s*color:\s*var\(--pmw-on-fill\)/s);
});

test('signed-in challenge detail follows the shell gutter and guest reader remains separate', () => {
    assert.match(detail, /mainClassName="reader gc-reader"/);
    assert.match(styles, /\.pm-app\.pm-member-sidebar-layout \.pm-member-growth-content > \.pm-member-page-surface\.gc-reader\s*\{[^}]*max-width:\s*100%[^}]*padding-inline:\s*0/s);
});
