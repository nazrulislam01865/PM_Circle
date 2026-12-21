import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('public-home prototype composition respects administrator visibility and shared layout', () => {
    const page = read('resources/js/pages/public/Home.tsx');
    const sections = ['content.hero.eyebrow', 'Today on PMwaypoint', 'content.scenario.heading', 'pmw-editorial', '<HomeResume', '<HomeAiPractice', '<HomeCourses', '<HomeCommunity', 'content.habits.heading', 'content.certification.section_heading', 'content.join.heading'];
    const positions = sections.map(section=>page.lastIndexOf(section));
    assert.ok(positions.every((pos,i)=>pos>=0 && (!i || pos>positions[i-1])));
    for (const component of ['HomeAction', 'HomeCertification', 'HomeCourses', 'HomeCommunity', 'HomeAiPractice', 'HomeResume', 'HomeEvents']) {
        assert.match(page, new RegExp(`<${component}\\b`), component);
    }
    for (const section of ['hero', 'activity', 'certification', 'courses', 'ai_features', 'community', 'members', 'habits', 'resume', 'trends', 'events', 'join']) {
        assert.ok(page.includes(`visible('${section}')`), section);
    }
    assert.match(page, /<PublicLayout\s+siteLayout\s+homePrototype/);
    const layout = read('resources/js/layouts/pm/PublicLayout.tsx');
    assert.match(layout, /const showHomeHeader = homePrototype \|\| isPublicView/);
    assert.match(layout, /showHomeHeader \? <HomeHeader eventsVisible=\{homeEventsVisible\}[^>]*\/> : <SiteHeader/);
    assert.match(layout, /homePrototype \? 'home' : footerVariant/);
});

test('the V2 post card reuses existing moderation-safe display and engagement services', () => {
    const card = read('resources/js/components/community/PostCardV2.tsx');
    assert.match(card, /PostEngagementActions/);
    assert.match(card, /PostContent/);
    assert.match(card, /post\.ai_generated/);
    assert.match(card, /PreviewEngagementActions/);
    assert.doesNotMatch(card, /buttonLabel=|prototypeIcon/);
    assert.doesNotMatch(card, /dangerouslySetInnerHTML/);
    assert.doesNotMatch(card, /fetch\(/);
});

test('homepage reads only bounded published catalog and upcoming event data', () => {
    const controller = read('app/Http/Controllers/PublicSite/HomeController.php');
    const catalog = read('app/Domain/Learning/Queries/DemoCourseCatalog.php');
    assert.match(controller, /\$courseLimit = \(int\) \$presentation\['courses'\]\['limit'\]/);
    assert.match(controller, /PublicHomepageCache::preview\('courses', \[\$courseLimit, 'lesson-count-v1'\], fn \(\) => app\(DemoCourseCatalog::class\)->all\(null, \$courseLimit\)\)/);
    assert.match(catalog, /LearningCourse::query\(\)->where\('is_published', true\)/);
    assert.match(catalog, /->when\(\$limit !== null, fn \(\$query\) => \$query->limit\(\$limit\)\)->get\(\)/);
    assert.match(catalog, /->catalogData\(\)/);
    const events = read('resources/js/components/home/v2/HomeEvents.tsx');
    assert.match(controller, /\$eventLimit = \(int\) \$presentation\['events'\]\['limit'\]/);
    assert.match(controller, /CommunityEvent::query\(\)->published\(\)->upcoming\(\)[\s\S]*?->limit\(\$limit\)/);
    assert.match(events, /eventHref\(item.slug\)/);
    assert.doesNotMatch(events, /homeEventPreviews|addPreview/);
    assert.doesNotMatch(events, /router\.(post|put|delete)|fetch\(/);
});

test('source files, local fallback media and centrally selected prototype typeface exist', () => {
    const photos = read('resources/js/components/home/v2/reference.ts');
    const homePhoto = read('resources/js/components/home/v2/HomePhoto.tsx');
    assert.match(homePhoto, /onError/);
    assert.match(homePhoto, /loading=\{eager \? 'eager' : 'lazy'\}/);
    assert.match(photos, /photoFallbacks/);
    for (const file of ['resources/css/pm-home-v2-layout.css', 'resources/css/pm-home-v2-sections.css', 'resources/css/pm-home-v2-responsive.css']) {
        assert.ok(existsSync(new URL(`../../${file}`, import.meta.url)), file);
    }
    assert.match(read('resources/css/pm-design-tokens.css'), /--font-ui:\s*"Inter"/);
    assert.match(read('resources/views/app.blade.php'), /family=Inter/);
    const layout = read('resources/css/pm-home-v2-layout.css');
    assert.match(layout, /pm-v2-section-heading-font/);
    assert.match(layout, /pm-v2-exam-card\s+\.pm-v2-card-image/);
    assert.match(read('resources/js/components/home/v2/HomeLearning.tsx'), /<BrowseCourseCard/);
    assert.match(read('resources/css/app.css'), /@import '\.\/pm-home-v2-layout\.css';/);
});


test('public-home proportions use reference public rail and preserve internal card styling', () => {
    const tokens = read('resources/css/pm-design-tokens.css');
    const responsive = read('resources/css/pm-home-v2-responsive.css');
    const layout = read('resources/css/pm-home-v2-layout.css');
    const sections = read('resources/css/pm-home-v2-sections.css');
    assert.match(tokens, /\.pm-app\.pm-page-shell\.pm-guest-public-shell,\s*\.pm-app\.pm-auth-shell\s*\{[^}]*--pm-v2-container-width: var\(--pm-public-reference-rail\)/s);
    assert.doesNotMatch(responsive, /--pm-v2-container-width\s*:/);
    assert.match(layout, /pm-v2-exam-card \.pm-v2-card-content \{ min-height: 205px/);
    assert.match(layout, /pm-v2-course-section \.pm-v2-course-track \{ grid-auto-columns: calc\(\(100% - 3 \* var\(--pm-guide-card-gap\)\) \/ 4\)/);
    assert.match(read('resources/css/pm-unified-engagement.css'), /\.pm-v2-post-actions[^\n]*\.pm-engagement-actions\.pm-post-engagement-row \.pm-home-action/);
    assert.match(sections, /pm-v2-scenario-card, \.pm-v2-post-card[^}]*overflow: visible/);
    assert.match(tokens, /--pm-v2-font-section-heading: var\(--pm-guide-text-h2\)/);
});

test('search control delegates to existing filtered routes without new database search endpoint', () => {
    const header = read('resources/js/components/home/v2/HomeHeader.tsx');
    const search = read('resources/js/components/home/v2/HomeSearch.tsx');
    assert.match(header, /<HomeSearch onClose=/);
    assert.match(header, /aria-expanded=\{searchOpen\}/);
    assert.match(search, /router\.get\(destination\.href, \{ \[destination\.parameter\]: searchText \}/);
    assert.match(search, /'\/daily-challenge'/);
    assert.match(search, /'\/members'/);
    assert.doesNotMatch(search, /'\/careers'/);
    assert.match(search, /event\.key === 'Escape'/);
    assert.doesNotMatch(search, /fetch\(/);
});

test('prototype post preview actions are not fake mutation endpoints', () => {
    const preview = read('resources/js/components/home/v2/PreviewEngagementActions.tsx');
    const post = read('resources/js/components/community/PostCardV2.tsx');
    assert.match(preview, /EngagementActionBar/);
    assert.match(preview, /<ReactionPicker/);
    assert.match(preview, /canInteract=\{false\}/);
    assert.match(preview, /onJoin\('save a post'\)/);
    assert.doesNotMatch(preview, /fetch\(|router\.(post|delete|put)/);
    assert.match(post, /<PreviewEngagementActions/);
    assert.match(post, /<PostEngagementActions/);
});
