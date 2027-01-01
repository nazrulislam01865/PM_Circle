import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { sidebarSections, pairsEntries, arrangeResume } from '../../resources/js/components/profile/resumeLayout.ts';

const sections = ['experience', 'skills', 'projects', 'certifications', 'education', 'achievements', 'languages', 'interests'];
const words = count => 'Delivery planning and reporting. '.repeat(count);
const cases = [
    { skills: [{ title: 'PHP' }], experience: [{ title: 'Company', description: words(4) }] },
    { skills: [{ title: 'Tools', description: words(9) }], education: [{ title: 'University', description: words(60) }], experience: [{ title: 'Company' }] },
    { skills: [{ title: 'Tools', description: words(30) }], certifications: Array(14).fill({ title: 'Certificate name', subtitle: 'Issuer' }), languages: [{ title: 'বাংলা', description: 'Native' }], education: [{ title: 'University', description: words(40) }], experience: [{ title: 'Company', description: words(110) }] },
];
test('the preview and the exported files place the same sections in the sidebar', () => {
    for (const document of cases) {
        const code = `require 'app/Domain/Identity/Services/ResumeLayout.php';$i=json_decode(stream_get_contents(STDIN),true);echo json_encode(App\\Domain\\Identity\\Services\\ResumeLayout::sidebarSections(['summary'=>$i['summary']],$i['document'],$i['sections']));`;
        const php = JSON.parse(execFileSync('php', ['-r', code], { input: JSON.stringify({ summary: words(5), document, sections }), encoding: 'utf8' }));
        assert.deepEqual([...sidebarSections(words(5), document, sections)], php);
    }
});
test('only short entries sit two across', () => {
    assert.equal(pairsEntries('competitions', [{ title: 'First' }, { title: 'Second' }]), true);
    assert.equal(pairsEntries('competitions', [{ title: 'First', description: 'Details' }, { title: 'Second' }]), false);
    assert.equal(pairsEntries('experience', [{ title: 'First' }, { title: 'Second' }]), false);
});
test('the preview and the exported files arrange parts the same way', () => {
    const layouts = [{}, { order: ['projects', 'summary'], columns: { experience: 'side', skills: 'main' } }, { order: ['interests', 'education', 'nope'], columns: [] }];
    for (const layout of layouts) for (const twoColumns of [true, false]) {
        const code = `require 'app/Domain/Identity/Services/ResumeLayout.php';$i=json_decode(stream_get_contents(STDIN),true);echo json_encode(App\\Domain\\Identity\\Services\\ResumeLayout::arrange(['summary'=>$i['summary']],$i['document'],$i['sections'],$i['layout'],$i['two']));`;
        const php = JSON.parse(execFileSync('php', ['-r', code], { input: JSON.stringify({ summary: words(5), document: cases[1], sections, layout, two: twoColumns }), encoding: 'utf8' }));
        const mine = arrangeResume(layout, words(5), cases[1], sections, twoColumns);
        assert.deepEqual(mine.order, php.order);
        assert.deepEqual([...mine.side].sort(), [...php.side].sort());
    }
});
