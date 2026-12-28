import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const overview=readFileSync(new URL('../../resources/js/components/scenarios/MemberChallengeOverview.tsx', import.meta.url),'utf8');
const challenge=readFileSync(new URL('../../resources/css/pm-growth-challenge.css', import.meta.url),'utf8');
const styles=readFileSync(new URL('../../resources/css/pm-member-body.css', import.meta.url),'utf8');
const list=readFileSync(new URL('../../resources/js/pages/scenarios/Index.tsx', import.meta.url),'utf8');
const detail=readFileSync(new URL('../../resources/js/pages/scenarios/Show.tsx', import.meta.url),'utf8');

test('members get the week, progress and today overview, guests get today\'s challenge first', () => {
    assert.match(list, /member \? <div className="gc-home">[\s\S]*<ChallengeWeek[\s\S]*<ChallengeProgress[\s\S]*<ChallengeToday[\s\S]*<\/div> : <>[\s\S]*className="gc-hero"/);
    assert.match(overview, /View response & feedback/);
    // Seven days must stay on one row on a phone, and the card stacks instead of squeezing.
    assert.match(challenge, /\.gc-week-days \{[^}]*repeat\(7, minmax\(0, 1fr\)\)/);
    assert.match(challenge, /@media \(max-width: 640px\)[\s\S]*grid-template-areas: 'art' 'copy' 'actions'/);
});

test('signed-in challenge detail follows the shell gutter and guest reader remains separate', () => {
    assert.match(detail, /mainClassName="reader gc-reader"/);
    assert.match(styles, /\.pm-app\.pm-member-sidebar-layout \.pm-member-growth-content > \.pm-member-page-surface\.gc-reader\s*\{[^}]*max-width:\s*100%[^}]*padding-inline:\s*0/s);
});
