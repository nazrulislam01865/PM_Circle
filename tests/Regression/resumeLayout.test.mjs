import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultResumeLayout, fitSteps, headingSizes, marginSizes, resumeLayoutProperties, spacingSizes } from '../../resources/js/components/profile/resumeLayout.ts';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const php = read('app/Domain/Identity/Services/ResumeLayout.php');
const table = name => {
    const source = php.match(new RegExp(`const ${name} = \\[(.+)\\];`))[1];
    return Object.fromEntries([...source.matchAll(/'(\w+)' => \[([\d., ]+)\]/g)].map(([, key, values]) => [key, values.split(',').map(Number)]));
};
test('the preview uses the same sizes as the PDF and Word files', () => {
    assert.deepEqual(table('SPACING'), structuredClone(spacingSizes));
    assert.deepEqual(table('HEADINGS'), structuredClone(headingSizes));
    assert.deepEqual(table('MARGINS'), structuredClone(marginSizes));
    assert.match(php, /'pages' => 2, 'spacing' => 'normal', 'headings' => 'medium', 'margins' => 'normal'/);
    assert.deepEqual(defaultResumeLayout, { pages: 2, spacing: 'normal', headings: 'medium', margins: 'normal' });
});
test('fitting only tightens, keeps the page goal and ends at the tightest layout', () => {
    const steps = fitSteps({ pages: 1, spacing: 'relaxed', headings: 'large', margins: 'wide' });
    const order = { spacing: Object.keys(spacingSizes), headings: Object.keys(headingSizes), margins: Object.keys(marginSizes) };
    steps.reduce((before, step) => {
        assert.equal(step.pages, 1);
        for (const key of Object.keys(order)) assert.ok(order[key].indexOf(step[key]) >= order[key].indexOf(before[key]));
        return step;
    });
    assert.deepEqual(steps.at(-1), { pages: 1, spacing: 'tight', headings: 'small', margins: 'narrow' });
    assert.deepEqual(fitSteps(steps.at(-1)), []);
});
test('no setting changes the 10pt body text', () => {
    assert.equal('--pm-resume-paper-body' in resumeLayoutProperties(defaultResumeLayout), false);
    assert.match(read('resources/css/pm-design-tokens.css'), /--pm-resume-paper-body: 1\.68cqi/);
    assert.match(read('resources/views/profile/resume-export.blade.php'), /font: 400 10pt\//);
});
