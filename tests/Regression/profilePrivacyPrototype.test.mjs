import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const config = read('config/profile_privacy.php');
const css = read('resources/css/pm-profile-privacy.css');
const jsx = read('resources/js/components/profile/ProfilePrivacyTab.tsx');
const page = read('resources/js/pages/settings/profile.tsx');
const appCss = read('resources/css/app.css');
const layout = read('resources/js/layouts/pm/MemberDashboardLayout.tsx');
const request = read('app/Http/Requests/Settings/ProfileUpdateRequest.php');
const controller = read('app/Http/Controllers/Settings/ProfileController.php');
const migration = read('database/migrations/2026_11_18_000004_add_profile_field_visibility.php');
const directories = read('app/Http/Controllers/Members/MemberDirectoryController.php');
const homepage = read('app/Http/Controllers/PublicSite/HomeController.php');

test('the four prototype groups preserve stored keys and clarify photo and delivery labels', () => {
  const groups = [...config.matchAll(/'title' => '([^']+)'/g)].map((x) => x[1]);
  assert.deepEqual(groups, ['Basic details', 'About & skills', 'Professional sections', 'Career preferences']);
  const labels = [...config.matchAll(/\['key' => '([^']+)', 'label' => '([^']+)'\]/g)].map((x) => x[2]);
  assert.equal(labels.length, 33);
  assert.ok(labels.includes('Profile photo'));
  assert.ok(labels.includes('Cover photo'));
  assert.ok(labels.includes('Project delivery approaches'));
  assert.doesNotMatch(config, /'Profile photo URL'|'Cover photo URL'|'Delivery methods'/);
  assert.deepEqual(labels.slice(0, 4), ['Full name','Professional headline','Current job title','Current organisation']);
  assert.ok(labels.includes('Certifications & licences'));
  assert.ok(labels.includes('Research work'));
  assert.ok(labels.includes('Interests'));
  assert.equal(labels.at(-1), 'Open to relocation');
});
test('privacy stays inside the existing profile page, member header and footer', () => {
  assert.match(page, /<ProfilePrivacyTab/);
  assert.match(page, /<MemberDashboardLayout/);
  assert.match(layout, /<MemberCompactHeader/);
  assert.match(layout, /<SiteFooter/);
  assert.match(read('resources/js/components/profile/ProfileWorkspaceHeader.tsx'), /'Manage your professional profile and who can see it\.'/);
  assert.match(read('resources/js/components/profile/ProfileWorkspaceHeader.tsx'), /Resume & imports/);
});
test('design controls exclusively reuse approved guide tokens', () => {
  for (const value of ['--s3','--s4','--s5','--border','--radius-control','--radius-card','--control-height','--control-touch','--text-h2','--text-ui','--line-ui','--font-ui','--ink','--muted']) {
    assert.ok(css.includes(`var(${value})`), `missing ${value}`);
  }
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b|\bfont-size:\s*\d+(?:px|rem)\b/);
  assert.match(jsx, /className="pm-select pm-privacy-select"/);
  assert.match(jsx, /className="pm-btn pm-btn-primary pm-privacy-save"/);
  assert.match(appCss, /@import '\.\/pm-profile-privacy\.css';/);
});
test('responsive page preserves rows, field labels and accessible controls', () => {
  assert.match(css, /@media \(max-width: 600px\)/);
  assert.match(jsx, /<fieldset/);
  assert.match(jsx, /htmlFor={`privacy-/);
  assert.match(jsx, /disabled={saving}/);
  assert.match(jsx, /aria-label=\{field.label\}/);
});
test('privacy choices save for the authenticated user with server validation', () => {
  assert.match(jsx, /router\.patch\('\/settings\/profile'/);
  assert.match(request, /ProfileFieldPrivacy::validationRules\(\$inline\)/);
  assert.match(read('app/Domain/Identity/Services/ProfileFieldPrivacy.php'), /Rule::in\(\['public', 'community', 'private'\]\)/);
  assert.match(controller, /'field_visibility'\s*,/);
  assert.match(migration, /\$table->jsonb\('field_visibility'\)/);
  assert.match(directories, /ProfileFieldPrivacy::visible/);
  assert.match(homepage, /ProfileFieldPrivacy::visible/);
  assert.match(controller, /'privacy' => \['profile'\]/);
});

test('privacy editor is full width, with short right-aligned actions and no obsolete sidebar', () => {
  assert.doesNotMatch(jsx, /VisibilityExplanation|SavedVisibilityPreview|Your account contact details and uploaded CV|Save privacy settings/);
  assert.match(jsx, /className="pm-privacy-layout pm-privacy-layout--full"/);
  assert.match(css, /\.pm-privacy-layout\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /\.pm-privacy-actions\s*\{[^}]*justify-content: flex-end/);
  assert.match(jsx, /saving \? 'Saving\.\.\.' : 'Save'/);
  assert.match(jsx, /setChoices\(\{ \.\.\.savedChoices \}\); setAudience\(savedAudience\)/);
});

test('directory filters and filter choices respect the same privacy keys', () => {
  const privacy = read('app/Domain/Identity/Services/ProfileFieldPrivacy.php');
  assert.match(privacy, /restrictPublicDirectoryField[\s\S]*?whereNull\(\$column\)->orWhereIn\(\$column, \$allowed\)/);
  for (const key of ['full_name','current_job_title','industry','city','country']) assert.ok(directories.includes(`'${key}', $viewer`));
  assert.match(directories, /filterOptions\(\$viewer\)/);
  assert.doesNotMatch(directories, /Cache::remember/);
  const projection = read('app/Domain/Identity/Services/MemberProfileOverview.php');
  for (const [,key] of config.matchAll(/'key' => '([^']+)'/g)) assert.ok(projection.includes(`'${key}'`), `missing visibility mapping ${key}`);
});
