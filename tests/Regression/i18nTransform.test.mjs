import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inScope } from '../../scripts/i18n/scope.mjs';
import { transform } from '../../scripts/i18n/transform.mjs';

function run(code) {
    const texts = [];
    const output = transform(code, 'C:/app/resources/js/pages/public/Example.tsx', { collect: (text) => texts.push(text) }).code;
    return { texts: [...new Set(texts)], output };
}

test('wraps text, shown attributes and both sides of a condition', () => {
    const { texts, output } = run('const A = ({ open }) => <a title="More links" className="big link" href="/About us">{open ? "Close menu" : "Open menu"}<b>Hello there</b></a>;');
    assert.deepEqual(texts.sort(), ['Close menu', 'Hello there', 'More links', 'Open menu']);
    assert.match(output, /className="big link" href="\/About us"/);
});

test('keeps one sentence whole so the word order can change', () => {
    const { texts, output } = run('const A = ({ count }) => <p><Icon/>You have {count} new <b>lessons</b> today.</p>;');
    assert.ok(texts.includes('You have {0} new {1} today.'));
    assert.ok(texts.includes('lessons'));
    assert.match(output, /<Icon ?\/>/);
});

test('leaves compared, stored and submitted values in English', () => {
    const { output } = run(`const roles = ['Project Manager'];
        const A = ({ role }) => <select onChange={() => save({ role: 'Project Manager' })}>{role === 'Project Manager' && <i>Yes sir</i>}
            {roles.map(item => <option key={item}>{item}</option>)}<option>Any role</option></select>;`);
    assert.match(output, /const roles = \['Project Manager'\]/);
    assert.match(output, /role: 'Project Manager'/);
    assert.match(output, /role === 'Project Manager'/);
    assert.match(output, /<option key=\{item\} value=\{item\}>/);
    assert.match(output, /value="Any role"/);
});

test('translates messages built outside JSX and in event handlers, but not addresses or classes', () => {
    const { texts, output } = run('const A = ({ n }) => <button className={`pm-item is-${n}`} onClick={() => { setError(`Try again in ${n} seconds.`); go(`/members/${n}`); toast.success("Saved"); }}>Go on</button>;');
    assert.deepEqual(texts.sort(), ['Go on', 'Saved', 'Try again in {0} seconds.']);
    assert.match(output, /go\(`\/members\/\$\{n\}`\)/);
});

test('translates the text side of a text-or-icon choice, and never the product name', () => {
    const { texts, output } = run('const A = ({ text, on }) => <><button>{text ? (on ? "Hide" : "Show") : <Eye/>}</button><a>PM<i>waypoint</i></a></>;');
    assert.deepEqual(texts.sort(), ['Hide', 'Show']);
    assert.match(output, /<i>waypoint<\/i>/);
});

test('respects translate="no"', () => assert.deepEqual(run('const A = () => <b translate="no">Keep this text</b>;').texts, []));

test('never touches the admin area', () => {
    assert.equal(inScope('C:/app/resources/js/pages/admin/Home.tsx'), false);
    assert.equal(inScope('C:/app/resources/js/pages/auth/admin-login.tsx'), false);
    assert.equal(inScope('C:\\app\\resources\\js\\pages\\public\\Home.tsx'), true);
});

test('shows dates in the page language but keeps machine formats', () => {
    const { output } = run(`const key = date.toLocaleDateString('en-CA');
        const A = () => <time>{date.toLocaleDateString('en-GB', { month: 'short' })}{new Intl.DateTimeFormat('en').format(date)}</time>;`);
    assert.match(output, /toLocaleDateString\('en-CA'\)/);
    assert.match(output, /_pm_dateLocale\('en-GB'\)/);
    assert.match(output, /DateTimeFormat\(_pm_dateLocale\('en'\)\)/);
});

test('leaves code marked i18n-skip and every non-admin screen in scope', () => {
    const { texts } = run(`// i18n-skip
        export const sample = { prompt: 'What should the manager do first?' };
        // i18n-skip
        function build() { return <h3>Technical Skills</h3>; }`);
    assert.deepEqual(texts, []);
    assert.equal(inScope('C:/app/resources/js/pages/newsletter/Index.tsx'), true);
    assert.equal(inScope('C:/app/resources/js/components/admin/ai/WorkspaceShared.tsx'), false);
    assert.equal(inScope('C:/app/resources/js/components/profile/resumeExport.ts'), false);
});

test('shows counts and fixed numbers through num, but not attributes', () => {
    const { output } = run('const A = ({ n }) => <div data-n={n} title={n}><b>{n}</b><i>24/7</i></div>;');
    assert.match(output, /_pm_num\(_pm_trd\(n\)\)/);
    assert.match(output, /_pm_num\("24\/7"\)/);
    assert.match(output, /title=\{_pm_trd\(n\)\}/);
});
