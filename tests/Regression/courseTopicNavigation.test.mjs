import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { courseTopicHref, matchesCourseSearch } from '../../resources/js/components/learning/courseCatalogSearch.ts';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const course = { title: 'Study for certification', summary: 'Study notes', category: 'Project Management', level: 'Intermediate', topicTags: ['PMP®', 'Exam Preparation', 'Risk & Quality'] };

test('topic links preserve the workspace and round-trip punctuation', () => {
    for (const root of ['/learning', '/dashboard/learning']) for (const topic of ['PMP®', 'Risk & Quality', 'Project Management']) {
        const url = new URL(courseTopicHref(root, topic), 'https://example.test');
        assert.equal(url.pathname, root);
        assert.equal(url.searchParams.get('search'), topic);
        assert.equal(url.searchParams.get('tab'), root.startsWith('/dashboard') ? 'courses' : null);
    }
});
test('catalog finds real categories and tags, with no fabricated results', () => {
    for (const topic of ['PMP®', 'Risk & Quality', 'project management', 'Exam  Preparation', 'Intermediate', 'study notes', '']) assert.equal(matchesCourseSearch(course, topic), true, topic);
    assert.equal(matchesCourseSearch(course, 'Scrum'), false);
    assert.equal(matchesCourseSearch({...course, topicTags: undefined}, 'PMP®'), false);
});
test('detail and catalog connect to the existing routes and minimal tag data', () => {
    assert.match(read('resources/js/components/learning/CourseDetail.tsx'), /<Link href=\{applicationUrl\(courseTopicHref\(catalogRoot, topic\)\)\}>\{topic\}<\/Link>/);
    assert.match(read('resources/js/pages/learning/CourseShow.tsx'), /catalogRoot=\{root\}/);
    assert.match(read('resources/js/components/learning/PublicCourseCatalog.tsx'), /get\('search'\)/);
    assert.match(read('resources/js/components/learning/PublicCourseCatalog.tsx'), /matchesCourseSearch\(course, search\)/);
    assert.match(read('app/Domain/Learning/Queries/DemoCourseCatalog.php'), /'topicTags' => \$course->presentationData\(\)\['tags'\],/);
    assert.match(read('app/Http/Controllers/Learning/LearningController.php'), /includeTopicTags: ! \$legacyTab/);
});
