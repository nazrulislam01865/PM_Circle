import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const ui = read('resources/js/components/learning/StartingPoint.tsx');
const backend = read('app/Domain/AI/Services/CourseStartingPoint.php');
const execution = read('app/Domain/AI/Services/AiExecutionService.php');
const styles = read('resources/css/pm-learning-public.css');
const migration = read('database/migrations/2026_12_03_000101_register_course_starting_point.php');

test('prototype keeps five ordered shared dropdowns and right-aligned primary/close actions', () => {
    assert.deepEqual([...ui.matchAll(/<AdminChoice[^>]+label="([^"]+)"/g)].map(m => m[1]), ['Career level', 'Topic', 'Learning goal', 'Study time per week', 'Access']);
    assert.match(ui, /<DialogContent[^>]*showCloseButton=\{false\}/);
    assert.match(ui, /Understand the fundamentals/);
    assert.match(ui, /Tell us what you want to learn and how much time you can set aside\./);
    assert.match(ui, /<button type="button" className="pm-guide-button is-outline pm-starting-point-close"/);
    assert.match(styles, /width: min\(29rem, calc\(100% - 2 \* var\(--s3\)\)\)/);
    assert.match(styles, /max-height: calc\(100dvh - 2 \* var\(--s3\)\)/);
});
test('recommendation results scroll independently with persistent shared dialog actions', () => {
    assert.match(ui, /<DialogHeader className="pm-starting-point-header">/);
    assert.match(ui, /<div className="pm-starting-point-body">/);
    assert.match(ui, /<DialogFooter className="pm-starting-point-actions">[\s\S]*?Close<\/button>[\s\S]*?Start again/);
    assert.match(ui, /<form id=\{formId\}[^>]*onSubmit=\{submit\}/);
    assert.match(ui, /<button type="submit" form=\{formId\}/);
    assert.match(styles, /\.pm-starting-point-body \{[^}]*min-height: 0;[^}]*overflow-y: auto/);
    assert.match(styles, /\.pm-starting-point-actions\[data-slot="dialog-footer"\] \{[^}]*flex: none;[^}]*justify-content: flex-end/);
    assert.match(styles, /\.pm-starting-point-result > \.pm-guide-button[^}]*justify-self: end/);
    assert.match(styles, /width: min\(37\.5rem, calc\(100% - 2 \* var\(--s3\)\)\)/);
});
test('catalog selections are server filtered and only public metadata is loaded', () => {
    assert.match(backend, /LearningCourse::query\(\)->where\('is_published', true\)/);
    assert.match(backend, /where\('level', \$preferences\['level'\]\)/);
    assert.match(backend, /where\('category', \$preferences\['topic'\]\)/);
    assert.match(backend, /whereIn\('access_tier', \['paid', 'pro'\]\)/);
    assert.match(backend, /get\(\['slug', 'title', 'summary', 'category', 'level', 'minutes', 'access_tier'\]\)/);
    assert.match(backend, /NO_MATCHING_COURSES/);
    assert.match(backend, /NARROW_COURSE_SELECTION/);
    assert.doesNotMatch(backend, /->lessons|->objectives|->resources/);
});
test('new operation is structured, non-chat, and uses shared membership credits', () => {
    const source = `require 'app/Domain/AI/Services/AiFeatureCatalog.php'; $c = new App\\Domain\\AI\\Services\\AiFeatureCatalog; echo json_encode([$c->schema('course_starting_point'), $c->isChat('course_starting_point'), $c::usesSharedCredits('course_starting_point')]);`;
    const [schema, chat, wallet] = JSON.parse(execFileSync('php', ['-r', source], { encoding: 'utf8' }));
    assert.deepEqual(schema.required, ['recommendations']);
    assert.deepEqual(schema.properties.recommendations.items.required, ['slug', 'reason']);
    assert.equal(schema.properties.recommendations.items.additionalProperties, false);
    assert.equal(chat, false); assert.equal(wallet, true);
    assert.match(migration, /'model' => 'gpt-5-nano'/);
    assert.match(migration, /'credit_tariff' => 1/);
});
test('invalid IDs are rejected by the actual PHP result validator', () => {
    const source = `require 'app/Domain/AI/Services/AiFeatureCatalog.php'; require 'app/Domain/AI/Support/AiFailure.php'; require 'app/Domain/AI/Services/CourseStartingPoint.php'; try { App\\Domain\\AI\\Services\\CourseStartingPoint::validateRecommendations(['recommendations'=>[['slug'=>'invented','reason'=>'Reason']]], [['slug'=>'real']]); echo 'unexpected'; } catch (App\\Domain\\AI\\Support\\AiFailure $e) { echo $e->safeCode; }`;
    assert.equal(execFileSync('php', ['-r', source], { encoding: 'utf8' }), 'INVALID_AI_RESPONSE');
    assert.match(execution, /CourseStartingPoint::validateRecommendations\(\$validated, \$context\['context'\]\['courses'\]\)/);
    assert.match(execution, /COURSE_CATALOG_CHANGED/);
});
test('client uses the existing authenticated gateway, does not call AI on mount, and retains pending request identity', () => {
    assert.match(ui, /api<Receipt>\('\/ai\/requests', \{ method: 'POST'/);
    assert.match(ui, /request\.current \?\?= requestKey\(\)/);
    assert.match(ui, /if \(!isMember\)/);
    assert.match(ui, /if \(!open \|\| !receiptId \|\| !waiting\) return/);
    assert.match(ui, /controller\.abort\(\)/);
    assert.match(ui, /courses\.find\(course => course\.slug === item\.slug\)/);
    assert.match(ui, /accepted_max_credits: maxCredits/);
    assert.match(ui, /PRICE_CHANGED/);
    assert.match(ui, /provider_status_unknown/);
    assert.doesNotMatch(ui, /startingQuestions|ranked\.sort/);
});

test('all five preferences must be explicitly selected before recommendations can be submitted', () => {
    const defaults = ui.match(/const DEFAULTS = (\{[^\n]+\});/)[1];
    const complete = ui.match(/const preferencesComplete = ([^;]+);/)[1];
    const initial = Function(`return (${defaults})`)();
    const isComplete = Function('preferences', `return ${complete}`);
    assert.deepEqual(initial, { level: '', topic: '', goal: '', weekly_hours: '', access: '' });
    assert.equal(isComplete(initial), false);
    const selected = { level: 'all', topic: 'all', goal: 'Understand the fundamentals', weekly_hours: '1', access: 'all' };
    for (const field of Object.keys(initial)) {
        assert.equal(isComplete({ ...selected, [field]: '' }), false, `${field} must be selected`);
    }
    assert.equal(isComplete(selected), true);
    const dropdowns = [...ui.matchAll(/<AdminChoice[^\n]+/g)].map(match => match[0]);
    assert.equal(dropdowns.length, 5);
    for (const dropdown of dropdowns) {
        assert.match(dropdown, /placeholder="Select [^"]+"/);
        assert.match(dropdown, / required disabled=/);
    }
    assert.match(ui, /if \(sending\.current \|\| waiting \|\| result \|\| !preferencesComplete\) return;/);
    assert.match(ui, /<button type="submit" form=\{formId\}[^>]*disabled=\{busy \|\| !preferencesComplete\}/);
    assert.match(ui, /function startAgain\(\) \{\s*setPreferences\(DEFAULTS\);/);
});
