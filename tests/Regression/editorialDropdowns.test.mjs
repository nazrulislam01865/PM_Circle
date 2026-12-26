import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const read = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('editorial filters and discussion sorting reuse the Help & Support control', () => {
    const support = read('resources/js/pages/support/ContactSupport.tsx');
    const list = read('resources/js/pages/newsletter/Index.tsx');
    const discussion = read('resources/js/components/newsroom/GrowthNewsDiscussion.tsx');
    const insights = read('resources/js/pages/trends/Index.tsx');
    for (const source of [support, list, discussion, insights]) {
        assert.match(source, /import \{ PMDropdown \} from '@\/components\/pm\/PMDropdown'/);
        assert.match(source, /<PMDropdown/);
    }
    for (const source of [list, discussion, insights]) assert.doesNotMatch(source, /<select\b/);
    assert.match(list, /value === 'all' \? '' : value\.slice\(6\)/);
    assert.match(list, /\['type', c\.filters\.allTypes, facets\.types\]/);
    assert.match(list, /\['topic', c\.filters\.allTopics, facets\.topics\]/);
    assert.match(list, /\['geo', c\.filters\.allAreas, facets\.geographies\]/);
    for (const value of ['relevant', 'newest', 'oldest']) assert.ok(discussion.includes(`value: '${value}'`));
    assert.ok(discussion.includes("endpoint + '?sort=' + nextSort + '&page=' + n"));
    assert.match(discussion, /disabled=\{busy\}/);
    assert.match(insights, /disabled required placeholder=\{text\}/);
    assert.match(insights, /apply\(Boolean\(filters\.saved\),filters\.topic,value as Filters\['sort'\]\)/);
});
