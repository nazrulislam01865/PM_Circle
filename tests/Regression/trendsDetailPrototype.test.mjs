import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { trendArticleHref } from '../../resources/js/data/pm-trends.ts';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const reports = JSON.parse(read('database/data/legacy-trend-reports.json'));
const sampleTrendReports = reports.filter(report => report.listed);
const trendArticles = reports.filter(report => !report.listed);
const page = read('resources/js/pages/trends/Show.tsx');
const css = read('resources/css/pm-trends-detail.css');
const tokens = read('resources/css/pm-design-tokens.css');

test('first report retains the approved title, content order, date, metadata and both local images', () => {
    const report = sampleTrendReports[0];
    assert.equal(report.readMinutes, 1);
    assert.equal(report.date, '22 Nov 2026');
    assert.equal(report.intro, '');
    assert.deepEqual(report.sections.map(section => section.title), ['Start with the project record', 'Keep accountability with the project team', '', 'Build an example for your portfolio']);
    assert.match(report.sections[0].text, /approved inputs such as the action log, decision register and the current schedule/);
    assert.match(report.sections[1].text, /Follow your organisation’s rules/);
    assert.match(report.sections[3].text, /Save an anonymised before-and-after example/);
    for (const url of [report.hero, report.sections[2].image]) assert.ok(existsSync(new URL(`../../public${url}`, import.meta.url)));
    assert.equal(report.sources[0].reportTitle, 'Apply AI for Project Management');
});

test('article detail uses the shared shell and the approved two-column reading layout', () => {
    assert.match(page, /<PublicLayout siteLayout homePrototype guideLayout active="\/insights">/);
    assert.match(page, /pm-insight-detail-grid/);
    assert.match(page, /<TrendCoverImage/);
    assert.match(page, /<InsightSidebar/);
    assert.match(page, /<InsightActions/);
    assert.match(read('resources/css/pm-insights.css'), /Georgia, 'Times New Roman', serif/);
});
test('canonical URLs and persistent reading list replace local bookmarks', () => {
    assert.match(read('app/Http/Controllers/PublicSite/ContentPagesController.php'), /TrendReports::published\(\)->where\('slug', \$slug\)/);
    assert.match(page, /<ReportDetail key=\{article.slug\}/);
    const actions=read('resources/js/components/trends/InsightActions.tsx');
    assert.match(actions, /SocialShareDialog/);
    assert.match(actions, /\/bookmark/);
    assert.doesNotMatch(actions+page, /localStorage/);
    for (const report of [...sampleTrendReports, ...trendArticles]) assert.equal(trendArticleHref(report.slug), `/insights/${report.slug}`);
});
test('persistent discussion validates comments and preserves sanitized article rendering', () => {
    const discussion=read('resources/js/components/trends/InsightDiscussion.tsx');
    assert.match(discussion, /Log in to comment/);
    assert.match(discussion, /maxLength=\{2000\}/);
    assert.match(discussion, /request_key/);
    assert.match(read('app/Domain/Trends/TrendReports.php'), /'html_input' => 'strip', 'allow_unsafe_links' => false/);
});
