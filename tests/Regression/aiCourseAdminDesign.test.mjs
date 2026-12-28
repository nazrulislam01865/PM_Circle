import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Source audit for the admin AI course pages: one stylesheet, central tokens,
// shared components and the unchanged admin shell.
const root = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../..',
);
const read = (file) => readFileSync(path.join(root, file), 'utf8');
// Formatter-independent view: collapse whitespace before matching source patterns.
const flat = (file) => read(file).replace(/\s+/g, ' ');
const walk = (dir) =>
    readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(
        (entry) =>
            entry.isDirectory()
                ? walk(`${dir}/${entry.name}`)
                : [`${dir}/${entry.name}`],
    );
const pages = walk('resources/js/pages/admin/ai-courses').filter((file) =>
    file.endsWith('.tsx'),
);
const components = walk('resources/js/components/admin/ai-courses').filter(
    (file) => /\.tsx?$/.test(file),
);
const css = read('resources/css/pm-ai-courses.css');
const cssFlat = css.replace(/\s+/g, ' ');
const cssBody = css.replace(/\/\*[\s\S]*?\*\//g, '');
const tokens = read('resources/css/pm-design-tokens.css');

test('every AI course page exists, renders through AcsPage and uses no admin-theme classes', () => {
    const names = pages.map((file) => path.basename(file, '.tsx')).sort();
    assert.deepEqual(names, [
        'Analytics',
        'Create',
        'Guide',
        'Index',
        'Overview',
        'Releases',
        'ReviewQueue',
        'Workspace',
    ]);
    for (const file of pages) {
        const source = flat(file);
        assert.match(
            source,
            path.basename(file) === 'Index.tsx'
                ? /<AcsPage title="[^"]+" active=\{canonicalPath\(listPath\)\}/
                : /<AcsPage title="[^"]+" active=\{acsPaths\./,
            `${file} must render AcsPage with a sidebar path`,
        );
        assert.doesNotMatch(
            source,
            /AdminLayout/,
            `${file} must not render the shell directly`,
        );
        assert.doesNotMatch(
            source,
            /className="[^"]*\bpm-admin-/,
            `${file} must not use admin-theme classes`,
        );
        assert.match(
            source,
            /from '@\/types\/ai-courses'|export default function Guide/,
            `${file} must type its props from the shared contract`,
        );
    }
    const page = flat('resources/js/components/admin/ai-courses/AcsPage.tsx');
    assert.match(
        page,
        /<AdminLayout title=\{title\} active=\{active\} breadcrumb=\{\['PMwaypoint', 'Administration', 'Courses', title\]\} ?>/,
    );
    assert.match(page, /<div className="pm-acs">/);
});

test('AI course pages and components avoid inline styles, literal type and literal colours', () => {
    for (const file of [...pages, ...components]) {
        const source = read(file);
        assert.doesNotMatch(source, /\bstyle=\{/, `${file}: inline style`);
        assert.doesNotMatch(
            source,
            /\b(fontSize|fontFamily|fontWeight|lineHeight)\s*:/,
            `${file}: literal typography`,
        );
        assert.doesNotMatch(
            source,
            /(?:text|font|leading|tracking|bg|border)-\[/,
            `${file}: arbitrary Tailwind value`,
        );
        assert.doesNotMatch(
            source,
            /#[0-9a-f]{3,8}\b(?![\w-])/i,
            `${file}: literal colour`,
        );
        assert.doesNotMatch(
            source,
            /className="[^"]*\b(?:text-(?:xs|sm|base|lg|xl)|font-(?:bold|semibold|medium))\b/,
            `${file}: utility type size`,
        );
    }
});

test('the reusable component set covers the prototype building blocks', () => {
    const source = components.map(read).join('\n');
    for (const name of [
        'AcsCard',
        'AcsHero',
        'AcsButton',
        'AcsLink',
        'AcsTag',
        'AcsNotice',
        'AcsState',
        'AcsInput',
        'AcsSelect',
        'AcsTextarea',
        'AcsFieldset',
        'AcsCheck',
        'AcsStepBar',
        'AcsWorkspaceHeader',
        'AcsActionsBar',
        'AcsJobBanner',
        'AcsLessonRow',
        'AcsLessonEditor',
        'AcsLessonPreview',
        'AcsIssues',
        'AcsMetric',
        'AcsFunnelRow',
        'AcsTable',
        'AcsConfirmDialog',
        'AcsToastProvider',
        'AcsPage',
    ]) {
        assert.match(source, new RegExp(`export function ${name}\\b`), name);
    }
    // The step rail turns into a select on small screens, as in the prototype.
    assert.match(source, /className="pm-acs-stepselect"/);
    assert.match(
        cssFlat,
        /@media \(max-width: 660px\) \{[\s\S]*?\.pm-acs \.pm-acs-stepbar \{ display: none; \}/,
    );
});

test('one scoped stylesheet consumes only defined --pm-acs tokens', () => {
    assert.match(
        read('resources/css/app.css'),
        /@import '\.\/pm-ai-courses\.css';/,
    );
    // Every selector is scoped to the page body.
    for (const [, selectors] of cssBody.matchAll(
        /(?:^|[{}])\s*([^{}@;]+?)\s*\{/g,
    )) {
        // Split on top-level commas only, so :is(h3, h4) stays one selector.
        let depth = 0;
        const parts = [''];
        for (const char of selectors) {
            if (char === '(') depth++;
            if (char === ')') depth--;
            if (char === ',' && depth === 0) parts.push('');
            else parts[parts.length - 1] += char;
        }
        for (const selector of parts
            .map((item) => item.replace(/\s+/g, ' ').trim())
            .filter(Boolean)) {
            assert.ok(
                /^\.pm-acs(?=[\s.:]|$)/.test(selector) ||
                    selector.startsWith('.pm-admin .pm-admin-content .pm-acs '),
                `unscoped selector: ${selector}`,
            );
        }
    }
    // No literal colours, shadows or type values in the feature stylesheet.
    assert.doesNotMatch(cssBody, /#[0-9a-f]{3,8}\b/i, 'literal hex colour');
    assert.doesNotMatch(
        cssBody,
        /\b(?:rgba?|hsla?)\(/,
        'literal colour function',
    );
    assert.doesNotMatch(
        cssBody,
        /font-family:(?!\s*(?:var\(--pm-acs-font\)|inherit))/,
        'font family must be the token',
    );
    for (const [, property, value] of cssBody.matchAll(
        /(?<![\w-])(font-size|font-weight|line-height|letter-spacing|color|background|box-shadow|accent-color)\s*:\s*([^;{}]+)/g,
    )) {
        const text = value.replace(/\s*!important\s*$/, '').trim();
        assert.ok(
            /var\(--/.test(text) ||
                ['inherit', 'none', 'transparent', 'normal', '0'].includes(
                    text,
                ),
            `${property}: ${text}`,
        );
    }
    const defined = new Set(
        [...tokens.matchAll(/(--pm-acs-[\w-]+)\s*:/g)].map((match) => match[1]),
    );
    const used = new Set(
        [...css.matchAll(/var\((--pm-acs-[\w-]+)/g)].map((match) => match[1]),
    );
    for (const name of used)
        assert.ok(defined.has(name), `undefined token ${name}`);
    for (const name of defined)
        assert.ok(
            used.has(name) || tokens.includes(`var(${name})`),
            `unused token ${name}`,
        );
    for (const breakpoint of [660, 520, 480])
        assert.match(
            css,
            new RegExp(`@media \\(max-width: ${breakpoint}px\\)`),
        );
});

test('the token block is verbatim from the prototype and reuses the bundled Space Grotesk', () => {
    assert.match(
        read('resources/css/pmw.css'),
        /@font-face \{\s*font-family: 'Space Grotesk';/,
    );
    const value = (name) =>
        tokens.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1].trim();
    assert.equal(
        value('--pm-acs-font'),
        '"Space Grotesk", "Noto Sans Bengali", Arial, sans-serif',
    );
    for (const [name, expected] of Object.entries({
        '--pm-acs-ink': '#211d35',
        '--pm-acs-muted': '#716d80',
        '--pm-acs-violet': '#5535d4',
        '--pm-acs-violet-hover': '#4024b8',
        '--pm-acs-focus': 'var(--pm-acs-violet)',
        '--pm-acs-tag-bg': '#eee9fd',
        '--pm-acs-tag-green-bg': '#d8f8ef',
        '--pm-acs-tag-ink-bg': '#ecebf0',
        '--pm-acs-card-border': '#e9e6ef',
        '--pm-acs-hero-bg': '#f7f3ff',
        '--pm-acs-active-bg': '#eee6ff',
        '--pm-acs-metric-value': '#39206d',
        '--pm-acs-text-h2': 'clamp(1.15rem, 3vw, 1.55rem)',
        '--pm-acs-text-control': '.875rem',
        '--pm-acs-text-tag': '.75rem',
        '--pm-acs-text-small': '.8125rem',
        '--pm-acs-text-table': '.87rem',
        '--pm-acs-text-metric': '1.35rem',
        '--pm-acs-card-pad': 'clamp(13px, 3vw, 22px)',
        '--pm-acs-radius-card': '12px',
        '--pm-acs-shadow-modal': '0 20px 70px #211d3533',
    }))
        assert.equal(value(name), expected, name);
});

test('workspace polls only while a generation job is queued or running, and approval needs both checks', () => {
    const workspace = flat('resources/js/pages/admin/ai-courses/Workspace.tsx');
    assert.match(
        workspace,
        /latestJob\?\.status === 'queued' \|\| draft\.latestJob\?\.status === 'running'/,
    );
    assert.match(workspace, /router\.reload\(\{ only: \['draft'\] \}\), 3000/);
    const review = flat(
        'resources/js/components/admin/ai-courses/workspace/StepReview.tsx',
    );
    assert.match(
        review,
        /disabled=\{ ?!draft\.canApprove \|\| !approval\.data\.confirm_facts \|\| !learnerChecked/,
    );
    assert.match(review, /learnerChecked = approval\.data\.confirm_learner && canCheckCover/);
    const publish = flat(
        'resources/js/components/admin/ai-courses/workspace/StepPublish.tsx',
    );
    assert.match(
        publish,
        /!permissions\.publishEnabled && \(? ?<AcsState tone="warning">/,
    );
    for (const file of [
        'AcsCourseRows.tsx',
        'workspace/StepPlan.tsx',
        'workspace/StepPublish.tsx',
    ]) {
        assert.match(
            read(`resources/js/components/admin/ai-courses/${file}`),
            /<AcsConfirmDialog\s/,
            `${file} confirms destructive actions`,
        );
    }
});

test('action rows are right-aligned through the shared AcsActions row; tabs stay left', () => {
    const rule = (selector) =>
        cssFlat.match(
            new RegExp(
                `${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`,
            ),
        )?.[1] ?? '';
    assert.match(
        rule('.pm-acs .pm-acs-actions'),
        /justify-content: flex-end;/,
        'the central action row class right-aligns its buttons',
    );
    for (const tabs of ['.pm-acs .pm-acs-stepbar', '.pm-acs .pm-acs-nav'])
        assert.doesNotMatch(
            rule(tabs),
            /justify-content/,
            `${tabs} stays left`,
        );
    assert.doesNotMatch(cssBody, /justify-self: start/);
    assert.doesNotMatch(cssBody, /pm-acs-create-actions/);
    assert.match(
        flat('resources/js/components/admin/ai-courses/AcsPrimitives.tsx'),
        /export function AcsActions\([^)]*\) \{ return <div className="pm-acs-actions">/,
    );
    for (const file of [...pages, ...components]) {
        const source = read(file);
        if (!file.endsWith('AcsPrimitives.tsx'))
            assert.doesNotMatch(
                source,
                /className="pm-acs-actions"/,
                `${file}: use <AcsActions> for action rows`,
            );
        // Every submit button sits inside an <AcsActions> row.
        for (const match of source.matchAll(/<AcsButton\s+type="submit"/g)) {
            const before = source.slice(0, match.index);
            assert.ok(
                before.lastIndexOf('<AcsActions>') >
                    before.lastIndexOf('</AcsActions>'),
                `${file}: submit button outside <AcsActions>`,
            );
        }
    }
    // Tab-style controls are never wrapped in the right-aligned row.
    const chrome = flat(
        'resources/js/components/admin/ai-courses/AcsWorkspaceChrome.tsx',
    );
    assert.match(
        chrome,
        /<div className="pm-acs-stepbar" aria-label="Course steps">/,
    );
    assert.match(
        flat('resources/js/pages/admin/ai-courses/Analytics.tsx'),
        /<nav className="pm-acs-nav" aria-label="Course data views">/,
    );
});

test('Create Course uses the full content width like the other AI course pages', () => {
    assert.doesNotMatch(cssBody, /max-width: 900px/);
    assert.doesNotMatch(cssBody, /margin-inline: auto/);
    const create = flat('resources/js/pages/admin/ai-courses/Create.tsx');
    assert.match(create, /<div className="pm-acs-create-head">/);
    assert.match(
        create,
        /<AcsActions> <AcsLink href=\{acsPaths\.index\} variant="outline"> Cancel <\/AcsLink> <AcsButton type="submit"/,
    );
});

test('lesson editor and preview cover knowledge checks, glossary, scenario and FAQ', () => {
    const editor = flat(
        'resources/js/components/admin/ai-courses/AcsLessonEditor.tsx',
    );
    for (const key of ['knowledge_checks:', 'glossary:', 'scenario:', 'faq:'])
        assert.ok(editor.includes(key), `payload key ${key}`);
    const helpers = flat(
        'resources/js/components/admin/ai-courses/acsKnowledgeChecks.ts',
    );
    for (const key of [
        'kind',
        'difficulty',
        'question_type',
        'prompt',
        'scenario_text',
        'options',
        'correct_option',
        'explanation',
    ])
        assert.match(helpers, new RegExp(`\\b${key}:`), key);
    const preview = flat(
        'resources/js/components/admin/ai-courses/AcsLessonPreview.tsx',
    );
    for (const heading of [
        'Knowledge checks',
        'Glossary',
        'Practice scenario',
        'FAQ',
    ])
        assert.ok(preview.includes(`<h3>${heading}</h3>`), heading);
    assert.match(
        flat(
            'resources/js/components/admin/ai-courses/workspace/StepGenerate.tsx',
        ),
        /<AcsLink href=\{connection\.setupHref\}> Open AI Setup <\/AcsLink>/,
    );
});

test('reviewers can review a finished lesson from its closed row without bypassing the course approval gates', () => {
    const row = flat('resources/js/components/admin/ai-courses/AcsLessonRow.tsx');
    const review = flat('resources/js/components/admin/ai-courses/workspace/StepReview.tsx');
    assert.match(row, /aria-expanded=\{open\} aria-controls=\{bodyId\}/);
    assert.match(row, /<\/button> <div className="pm-acs-review-action">\{action\}<\/div>/);
    assert.match(row, /id=\{bodyId\} hidden=\{!open\}/);
    assert.match(review, /action=\{lesson\.content && lesson\.outcome\.trim\(\) && !lesson\.starter && permissions\.canReview && draft\.stage !== 'published'/);
    assert.match(review, /acsUrl\.lessonReview\(draft\.id, lesson\)/);
    assert.match(review, /cover_version: event\.target\.checked && draft\.cover\?\.required \? currentCover : null/);
    assert.match(review, /!draft\.canApprove \|\| !approval\.data\.confirm_facts \|\| !learnerChecked/);
});
