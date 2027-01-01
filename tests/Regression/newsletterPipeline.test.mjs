import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) =>
    readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const folder = 'resources/js/components/admin/newsletter/';
const sources = readdirSync(new URL(`../../${folder}`, import.meta.url))
    .map((file) => read(folder + file))
    .join('\n');
const pages = ['Setup', 'ReviewQueue', 'Preview', 'Logs']
    .map((name) => read(`resources/js/pages/admin/Newsletter${name}.tsx`))
    .join('\n');

test('newsletter screens keep every function under its plain label', () => {
    for (const label of [
        'Settings',
        'Review Queue',
        'Live Preview',
        'History & sources',
        'Simulate Pipeline Run',
        'Write an article',
        'Auto Mode (Scheduled)',
        'Manual Mode (Research & Review)',
        'Schedule Builder',
        'Weekly Days',
        'Specific Dates',
        '+ Add Slot',
        'Max Posts Per Day',
        'Share Deduplication Memory',
        'Topic or headline idea',
        'What should it focus on?',
        'Cancel Schedule',
        'Unpublish',
        'Similarity Filter',
        'Breaking Update',
        '+ Exclude',
        'Auto-Publish Confidence Gate',
        'Review & publish',
        'Pick an article, edit anything you like, then approve it to go live.',
        'To review',
        'Scheduled',
        'Save Draft',
        'Approve & Publish',
        'Cover image',
        'Make a new cover',
        'Try the backup cover',
        'Short summary under the headline',
        'Key takeaways (3 short points)',
        'System check',
        'Details Page Layout',
        'AI-Arranged Details Page',
        'Select words and use the buttons to format them.',
        'SEO Slug',
        'Meta Description',
        'Verified Source Attribution (Live Grounded URLs)',
        'Newsroom feed',
        'Article Detail View',
        'Mobile (390px)',
        'Published articles & intelligence',
        'Read full story',
        'Normal Fresh News Run',
        'Duplicate News Detected',
        'No Fresh News Available',
        'Image API Timeout',
        'Live Tokens',
        'Run Simulation',
        'Write article',
    ]) {
        assert.ok(
            (sources + pages)
                .replaceAll('&amp;', '&')
                .replace(/\s+/g, ' ')
                .toLowerCase()
                .includes(label.toLowerCase()),
            `missing: ${label}`,
        );
    }
});

test('newsletter stays separate from insights', () => {
    assert.doesNotMatch(
        sources + pages,
        /from ['"][^'"]*(newsroom|insights|trends)/i,
    );
    assert.match(
        read('routes/application.php'),
        /prefix\('newsroom'\)->name\('newsletter\.'\)/,
    );
});

test('newsletter styles are scoped and use theme font sizes', () => {
    const css = read('resources/css/pm-newsletter.css').replace(
        /\/\*[\s\S]*?\*\//g,
        '',
    );
    for (const [, selector] of css.matchAll(/([^{}]+)\{/g)) {
        if (selector.trim().startsWith('@')) continue;
        assert.match(
            selector,
            /\.(?:pm-newsletter-studio|nl-|is-)/,
            `unscoped: ${selector.trim()}`,
        );
    }
    assert.doesNotMatch(css, /font-size:(?!\s*(?:var\(|inherit))/);
});

test('every newsletter admin route has a permission and its own rate limit', () => {
    const routes = read('routes/application.php');
    const start = routes.indexOf("Route::prefix('newsroom')->name('newsletter.')");
    const group = routes.slice(start, routes.indexOf('\n    });', start));
    const names = [...group.matchAll(/->name\('([\w.-]+)'\);/g)].map(
        (match) => match[1],
    );
    const access = read('config/admin-access.php');
    assert.equal(names.length, 27);
    for (const name of names)
        assert.ok(
            access.includes(`'admin.newsletter.${name}'`),
            `unmapped: ${name}`,
        );
    // Without a prefix Laravel shares one counter per person, so autosaves would use up smaller limits.
    assert.doesNotMatch(group, /throttle:\d+,1'/);
});

test('newsroom list and studio follow the central design guideline', () => {
    const index = read('resources/js/pages/newsletter/Index.tsx');
    assert.match(index, /GrowthLayout/);
    assert.match(index, /<h1>News &amp; Insights<\/h1>/);
    assert.match(index, /aria-label="Newsroom views"/);
    assert.match(index, /aria-current=/); // Public and member readers use the same prototype shell.
    const css = read('resources/css/pm-newsletter.css');
    const studio = css.slice(0, css.indexOf('/* The AI arranges the article'));
    assert.match(studio, /--nl-blue: var\(--pm-action-blue\)/);
    assert.doesNotMatch(studio, /#[0-9a-f]{3,8}\b/i);
    const list = css.slice(
        css.indexOf('/* Newsroom list'),
        css.indexOf('/* Full surface width'),
    );
    assert.doesNotMatch(list, /#[0-9a-f]{3,8}\b|Georgia|uppercase/i);
    assert.doesNotMatch(
        read(`${folder}ReviewEditor.tsx`),
        /slice\(0, 3\)|references\.length >= 3/,
    );
});

test('a published article stays editable, and its changes are published separately', () => {
    const editor = read('resources/js/components/admin/newsletter/ReviewEditor.tsx');
    assert.match(editor, /issue\.status === 'pending_review' \|\| live/);
    assert.match(editor, /Publish update/);
});
