import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url),'utf8');
const exists = path => existsSync(new URL(`../../${path}`, import.meta.url));
test('summary is bounded in shared editor and server validation; imports reuse the same rules', () => {
    assert.match(read('resources/js/pages/admin/LearningCourseEditor.tsx'), /maxLength=\{5000\} value=\{value.summary\}/);
    assert.match(read('app/Http/Requests/Admin/SaveLearningCourseRequest.php'), /'summary' => \['required', 'string', 'max:5000'\]/);
    assert.match(read('app/Services/Learning/CourseBulkImporter.php'), /SaveLearningCourseRequest::courseRules/);
    assert.match(read('app/Models/LearningCourse.php'), /mb_strlen\(\(string\) \$this->summary\) > 5000/);
});
test('cover aligns to the top and the full description remains separate', () => {
    assert.match(read('resources/css/pm-learning-course-detail.css'), /\.pm-course-detail-cover \{[^}]*align-self: start/);
    assert.match(read('resources/css/pm-learning-public.css'), /-webkit-line-clamp: 4/);
    assert.match(read('resources/js/components/learning/CourseDetail.tsx'), /course\.overview \|\| course\.summary/);
});
test('retired feature is unavailable in AI routes and credentials', () => {
    assert.doesNotMatch(read('routes/web.php'), /feed-moderation|\/recheck|\/repost/);
    assert.doesNotMatch(read('app/Domain/AI/Services/AiRuntimeSettings.php'), /post_check_api_key/);
    assert.doesNotMatch(read('config/pm-ai.php'), /post_check/);
    for (const name of ['PostContentCheckService','PostCheckBudget','OmniPostModerationService','FeedModerationSettings']) assert.equal(exists(`app/Domain/AI/Services/${name}.php`), false);
});
test('Daily Challenge uses the same selected credential for Responses and moderation', () => {
    const provider=read('app/Domain/AI/Providers/OpenAiResponsesProvider.php');
    assert.match(provider, /credential\(\$daily \? 'daily_challenge_api_key' : 'api_key'\)/);
    assert.match(provider, /\$moderationClient = .*\n\s*\? Http::withToken\(\$key\)/);
    assert.match(provider, /\$moderationClient->post\(config\('pm-ai.endpoint'\)\.'\/moderations'/);
    assert.match(read('app/Domain/DailyChallenge/Services/DailyChallengeModerationProbe.php'), /dailyChallengeModerationSecret\(\)/);
    assert.doesNotMatch(provider, /post_check_api_key|moderationSecret\(/);
});
test('ordinary posts and comments publish without checker while anonymous posts stay private', () => {
    const publish=read('app/Domain/Community/Actions/PublishPost.php');
    assert.match(publish, /'status' => \$anonymous \? 'pending_review' : 'published'/);
    assert.doesNotMatch(publish, /CheckCommunityPost::dispatch/);
    assert.doesNotMatch(read('app/Http/Controllers/Community/PostInteractionController.php'), /CheckCommunityComment::dispatch/);
    assert.doesNotMatch(read('app/Services/Learning/LessonInteractions.php'), /CheckLessonContribution::dispatch/);
    assert.doesNotMatch(read('resources/js/components/community/CommentComposer.tsx'), /\/recheck|\/check-status/);
});
test('migration retains old full descriptions and holds private content', () => {
    const m=read('database/migrations/2026_11_30_000102_limit_course_summaries_and_retire_post_check_ai.php');
    assert.match(m, /chunkById\(200/);
    assert.match(m, /mb_substr\(\$summary, 0, 499\)/);
    assert.match(m, /'overview' => \$overview/);
    assert.match(m, /'status' => 'pending_review'/);
    assert.match(m, /'enabled' => false/);
    assert.doesNotMatch(m, /->delete\(|dropColumn|dropIfExists/);
});
