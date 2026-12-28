import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const feed = read('resources/js/pages/community/Feed.tsx');
const controller = read('app/Http/Controllers/Community/PostController.php');
const directory = read('resources/js/pages/members/Directory.tsx');
const directoryController = read('app/Http/Controllers/Members/MemberDirectoryController.php');

test('community uses the homepage sticky tab shell and live moderation count', () => {
    assert.match(feed, /pm-dash-feed-sticky-controls pm-community-sticky-tabs/);
    assert.match(feed, /<FeedScopeTabs active=\{feedTab\} counts=\{\{ \.\.\.counts, private: checks\.private_count \}\} showPrivate/);
    assert.match(read('resources/css/pm-member-sidebar-restore.css'), /\.pm-member-sidebar-layout \.pm-dash-feed-sticky-controls,[\s\S]*?top: calc\(var\(--header-height\) \+ var\(--pm-member-offer-top\)\)/);
});
test('restricted cards are isolated from ordinary published and pending feed cards', () => {
    assert.match(feed, /checks\.posts\.filter\(post => privateTab[\s\S]*?post\.status !== 'restricted'/);
    assert.match(feed, /!privateTab && \(feed\.items\.length/);
    assert.match(feed, /privateTab && visibleChecking\.length === 0/);
    assert.match(controller, /abort_if\(\$tab === 'private' && ! \$canCompose, 403\)/);
    assert.match(controller, /'posts' => \$tab === 'private'[\s\S]*?\['data' => \[\], 'next_cursor' => null, 'previous_cursor' => null, 'has_more' => false\]/);
    assert.match(read('app/Domain/Community/Queries/PostCheckFeed.php'), /where\('author_id', \$userId\)/);
    assert.match(read('app/Models/Post.php'), /where\('posts.status', 'published'\)[\s\S]*?whereNotExists/);
});
test('directory options are server-derived, privacy-filtered, and exclude empty values', () => {
    for (const field of ['roles', 'industries', 'locations']) assert.match(directory, new RegExp(`options=\\{filterOptions\\.${field}`));
    assert.match(directoryController, /'filterOptions' => \$this->filterOptions\(\$viewer\)/);
    for (const field of ['current_job_title', 'industry', 'city', 'country']) assert.match(directoryController, new RegExp(`restrictPublicDirectoryField\\(\\$\\w+Query, '${field}', \\$viewer\\)`));
    assert.match(directoryController, /TRIM\(role\) <> ''/);
    assert.match(directoryController, /TRIM\(industry\) <> ''/);
    assert.match(directoryController, /TRIM\(COALESCE\(city, ''\)\) <> ''/);
});
test('sort is mandatory, the search follows server state and the count is removed', () => {
    assert.match(directory, /useEffect\(\(\) => setTerm\(search\), \[search\]\)/);
    assert.match(directory, /placeholder=\{content\.filters\.recentSort\} required value=\{filters.sort\}/);
    assert.equal(JSON.parse(read('resources/js/data/member-directory.json')).filters.recentSort, 'Recently joined');
    assert.doesNotMatch(directory, /visibleTotal/);
    assert.match(directory, /\{ search: term.trim\(\), \.\.\.filters, \.\.\.next \}/);
    assert.match(read('resources/css/pm-member-directory.css'), /\.pm-members-subheading \{[^}]*justify-content: flex-end;[^}]*margin-block: var\(--s4\)/);
});
