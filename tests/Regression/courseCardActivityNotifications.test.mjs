import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
test('course cards share the existing recommendation aggregate, not per-card requests', () => {
    const query = read('app/Domain/Learning/Queries/DemoCourseCatalog.php');
    assert.match(query, /private function catalogQuery[\s\S]*?withCount\('recommendations'\)/);
    assert.match(read('app/Models/LearningCourse.php'), /'recommendCount' => \(int\) \(\$attributes\['recommendations_count'\] \?\? 0\)/);
    assert.match(read('app/Services/Learning/CourseLessonProgress.php'), /public function enrolledCourses[\s\S]*?withCount\('recommendations'\)->get\(\)/);
    for (const component of ['PublicCourseCatalog','CourseWorkspace','CourseCard']) {
        assert.match(read(`resources/js/components/learning/${component}.tsx`), /<CourseCardSocial[\s\S]*?recommendCount=\{course.recommendCount\}/);
    }
    const social = read('resources/js/components/learning/CourseCardSocial.tsx');
    assert.match(social, /<ThumbsUp/);
    assert.match(social, /recommendCount.toLocaleString/);
    assert.match(social, /<CourseShareAction/);
    assert.doesNotMatch(social, /fetch\(|router\./);
});
test('single share dialog serves cards and detail and never shares private lesson URLs', () => {
    const share = read('resources/js/components/learning/CourseShareAction.tsx');
    assert.match(read('resources/js/components/learning/CourseDetail.tsx'), /<CourseShareAction slug=\{course.slug\}/);
    assert.match(share, /new URL\(demoCourseHref\(slug\), window.location.origin\)/);
    assert.match(share, /navigator.clipboard.writeText\(publicUrl\)/);
    assert.match(share, /readOnly value=\{shareLink \|\| shareUrl\}/);
    assert.doesNotMatch(share, /\/dashboard\/learning|\/lessons\//);
});
test('personal notification topic defaults match settings and every producer uses the shared check', () => {
    const config = JSON.parse(read('config/account_settings.php').split("<<<'JSON'\n")[1].split('\nJSON\n')[0]);
    const fields = Object.fromEntries(config.flatMap(section=>section[3].flatMap(group=>group[1])).map(field=>[field.id,field]));
    const preferences = read('app/Domain/Notifications/ActivityPreferences.php');
    for (const [key, path] of Object.entries({learnNotify:'app/Services/Learning/CourseLessonProgress.php',examNotify:'app/Http/Controllers/Exam/PmpExamController.php',eventNotify:'app/Http/Controllers/PublicSite/EventPreviewController.php',usageNotify:'app/Domain/AI/Services/AiGateway.php'})) {
        assert.equal(fields[key].value,true);
        assert.ok(preferences.includes(`'${key}'`));
        assert.match(read(path), new RegExp(`ActivityPreferences::topicEnabled[^\\n]*'${key}'`));
    }
    assert.match(preferences,/\$preferences\[\$topic\] \?\?/);
    assert.match(preferences,/self::topicEnabled\(\$preferences, self::topic\(\$eventKey\)\)/);
    assert.equal(fields.mail.value,false);
});
test('notification private transport sends csrf and database fallback remains', () => {
    const client = read('resources/js/components/notifications/NotificationCenter.tsx');
    assert.match(client,/channelAuthorization: \{ endpoint: '\/broadcasting\/auth'[^\n]*'X-CSRF-TOKEN'/);
    assert.match(client,/window.setInterval/);
    const backend=read('app/Http/Controllers/Account/NotificationController.php');
    assert.match(backend,/where\('notifiable_id', \$request->user\(\)->id\)/);
    assert.match(backend,/where\('in_app', true\)/);
});

test('catalog activity indicators and share occupy the rating and learner row', () => {
    const card = read('resources/js/components/learning/PublicCourseCatalog.tsx');
    const row = card.split('<div className="pm-learn-v3-course-social">')[1].split('</div>')[0];
    assert.match(row, /<RatingStars/);
    assert.match(row, /No reviews yet/);
    assert.match(row, /<Users size=\{14\}/);
    assert.match(row, /course\.learnerCount\.toLocaleString/);
    assert.match(row, /<CourseCardSocial/);
    assert.equal((card.match(/<CourseCardSocial/g) ?? []).length, 1);
    const css = read('resources/css/pm-learning-public.css');
    assert.match(css, /\.pm-learn-v3-course-social \{ display: flex; align-items: center; flex-wrap: wrap;/);
    assert.match(css, /\.pm-learn-v3-course-social \.pm-course-card-social \{ display: contents; \}/);
    assert.match(css, /\.pm-learn-v3-course-social \{[^}]*justify-content: space-between; gap: var\(--s1\) var\(--s2\)/);
    assert.match(css, /@container course-card-metrics \(min-width: 22rem\)/);
});
