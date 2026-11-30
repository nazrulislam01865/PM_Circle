import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasFinalizedProfileReward, needsProfileCompletionRefresh, rememberProfileCompletion } from '../../resources/js/components/dashboard/profileCompletionSnapshot.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const service = read('app/Domain/Billing/Services/ProfileCompletionRewardService.php');
const card = read('resources/js/components/rewards/ProfileCompletionReward.tsx');
const css = read('resources/css/pm-profile-reward.css');

test('both sidebars use a single reward card with central heading, body and control tokens', () => {
    assert.match(read('resources/js/components/dashboard/MemberHomeOverview.tsx'), /<ProfileCompletionReward reward=\{dashboard.reward\} \/>/);
    assert.match(read('resources/js/pages/settings/profile.tsx'), /<ProfileCompletionReward reward=\{staleReward \? null : profileReward\} \/>/);
    assert.doesNotMatch(card, /variant/);
    assert.doesNotMatch(css, /\.pm-profile-reward-(?:profile|dashboard)\b/);
    for (const token of ['--text-h3', '--text-sm', '--text-ui', '--control-touch', '--pm-guide-card-padding', '--radius-card', '--radius-control']) assert.ok(css.includes(`var(${token})`));
});

test('persisted invalidation blocks coupon presentation and both redemption paths', () => {
    assert.match(service, /forceFill\(\['invalidated_at' => now\(\)\]\)->save\(\)/);
    assert.match(service, /\$reward->invalidated_at \? 'issued_once'/);
    assert.match(service, /'code' => \$status === 'ready' \? \$reward->code : null/);
    for (const method of ['discountMinor', 'markRedeemedAfterVerifiedPayment']) {
        const body = service.slice(service.indexOf(`function ${method}`));
        assert.match(body, /\$reward->invalidated_at/);
        assert.match(body, /profilePercentage\(\$user->fresh\(\)\) !== 100/);
    }
    assert.match(card, /reward.status === 'issued_once'/);
    assert.match(card, /Profile rewards are generated only once/);
    assert.match(read('database/migrations/2026_11_28_235900_add_invalidated_at_to_profile_completion_rewards.php'), /timestampTz\('invalidated_at'\)->nullable\(\)/);
    assert.match(read('database/migrations/2026_11_16_000001_create_profile_completion_rewards.php'), /foreignId\('user_id'\)->unique\(\)/);
});

test('profile mutation reconciliation uses a transaction and per-member lock, without trusting the browser score', () => {
    const middleware = read('app/Http/Middleware/SyncProfileCompletionReward.php');
    assert.match(middleware, /DB::transaction/);
    assert.match(middleware, /User::query\(\)->lockForUpdate\(\)/);
    assert.ok(middleware.indexOf('$response = $next($request)') < middleware.indexOf('->forMember($user->fresh())'));
    const routes = read('routes/settings.php');
    for (const action of ['update', 'experiences.save', 'experiences.delete', 'projects.save', 'projects.delete', 'educations.save', 'educations.delete', 'certifications.save', 'certifications.delete', 'import.apply']) {
        assert.ok(routes.includes(`->middleware(SyncProfileCompletionReward::class)->name('profile.${action}')`));
    }
    assert.match(read('routes/web.php'), /SyncProfileCompletionReward::class\]\)->name\('member.resume-assistant.save'\)/);
    assert.match(middleware, /routeIs\('member.resume-assistant.save'\) && \$request->input\('action'\) === 'draft'/);
});

test('restoring an older 100% Home payload cannot bypass a changed reward state', () => {
    rememberProfileCompletion(9, 100, 'issued_once');
    assert.equal(needsProfileCompletionRefresh(9, 100, 'ready'), true);
    assert.equal(needsProfileCompletionRefresh(9, 100, 'issued_once'), false);
    assert.equal(needsProfileCompletionRefresh(10, 100, 'ready'), false);
    assert.equal(hasFinalizedProfileReward(9, 'ready'), true);
    assert.equal(hasFinalizedProfileReward(9, 'issued_once'), false);
    assert.equal(hasFinalizedProfileReward(10, 'ready'), false);
    assert.match(read('resources/js/pages/account/Dashboard.tsx'), /staleIdentity \? \{ \.\.\.dashboard, reward: null \}/);
});

test('all reward descriptions use supporting typography and body colour while metadata remains muted', () => {
    assert.match(card, /Complete your profile to earn \$\{reward.discountLabel\} an eligible Exam Simulator\./);
    assert.doesNotMatch(card, /Available when required fields are complete|Get .*off an eligible Exam Simulator when all required reward profile fields are complete/);
    assert.match(css, /\.pm-profile-reward-main > p \{[^}]*var\(--text-sm\)\/var\(--line-sm\)[^}]*color: var\(--text\)/);
    assert.doesNotMatch(css, /\.pm-profile-reward-main > p \{[^}]*var\(--text-body\)/);
    assert.match(css, /\.pm-profile-reward-main > :is\(\.pm-profile-reward-expiry, \.pm-profile-reward-note, \.pm-profile-reward-error\) \{[^}]*var\(--text-sm\)[^}]*color: var\(--muted\)/);
    assert.match(css, /\.pm-profile-reward-main > \.pm-profile-reward-error \{ color: var\(--red\)/);
});

test('finalized reward messages use the same supporting typography as adjacent sidebar labels', () => {
    assert.match(card, /<p className=\{ready \|\| reward\.status === 'pending' \? undefined : 'pm-profile-reward-note'\}>/);
    const tokens = read('resources/css/pm-design-tokens.css');
    assert.match(tokens, /--text-sm: var\(--pm-guide-text-meta\)/);
    assert.match(tokens, /--pm-guide-text-meta: var\(--text-ui\)/);
    assert.match(tokens, /--text-ui: \.875rem/);
    assert.match(read('resources/css/pm-member-overview.css'), /\.pm-member-overview-summary-copy \{[^}]*var\(--text-sm\)\/var\(--line-sm\)/);
});
