# Career Trends: title guidelines, English and approval diagnostics

## Root cause and scope

The reported draft #52 had collected the required evidence and retained generated content. Its review was blocked by `TREND_REPEATED_CONTENT`. The old generator supplied both a legacy date-based title pattern and instructions for unique AI-written headlines, which could produce repeated generic titles. The screenshot alone cannot identify whether a committed report matched the title, summary or both; the detail API now reports those exact fields from current committed history.

## Implementation

- `template_title` is a validated, editable JSON setting, shown under Generation template and in the template preview. Existing configurations get a default guideline without a schema migration.
- Career Trends settings are normalized to English on read, write, research and report admission. The language selector and options are removed; other platform language features are unchanged. Already submitted immutable AI request snapshots and existing report content are not automatically rewritten.
- Unique headline mode removes `title_pattern` from the AI report context. Fixed-pattern mode preserves the existing pattern and placeholders. The AI prompt explicitly prioritizes title guidance and evidence-based English headlines.
- Manual report correction adopts the latest saved headline settings. If only the title matches recent history, correction reuses the saved evidence instead of launching another web search. The model receives the previous duplicate fields. Existing retry caps, accounting, moderation and quality rules remain in place.
- The draft details endpoint reports current `duplicate_fields` against approved/published history. The approval and release endpoints return those fields on a genuine duplicate rejection. Pending-only matches are advisory; committed matches continue to block approval/release. The review modal shows an actionable warning, highlights the affected fields, supports eligible AI correction and provides a refresh action. Saved edits are rechecked by the server before approval.

## Deployment

Apply the changed-files patch from the existing Laravel project root after committing or backing up your current changes. No migrations or additional credentials are needed. Run `php artisan optimize:clear`, `npm run build`, and `php artisan queue:restart`. Restart long-running editorial workers through the existing process manager if necessary. Do not replace production `.env`, storage or the database with a source archive.

## Validation performed in the build environment

- PHP syntax: 419/419 application and targeted feature/regression files passed.
- Title policy regression: 10 passed; 4 duplicate normalization checks skipped because PHP mbstring is unavailable here (run locally with mbstring).
- Existing generation, evidence and provider safety standalone checks: 29, 39 and 19 passed respectively.
- TypeScript TSX transpilation syntax checks for the two modified components: passed. This is not a full typecheck or frontend build.
- New Node regressions: 3/3 passed. Combined Career Trends Node regression suite: 27/28 passed; the remaining pre-existing assertion expects a different Daily Challenge controller history call. The unrelated controller and test were not changed.
- Laravel feature tests are added/extended for saved title guidance, legacy language normalization, exact duplicate fields, same-draft correction with the newest guidance, reuse of sources, advisory-only pending drafts, and approval/release after correction. They could not be executed here because Composer dependencies and required PHP extensions/database are absent.
- Live AI generation was not exercised; source availability, provider behavior and the real contents of draft #52 must be verified on the deployed system.

## Local verification

Use the existing configured test environment (not the production database):

```sh
php tests/Regression/CareerTrendTitleCheck.php
php tests/Regression/CareerTrendGenerationCheck.php
node --test tests/Regression/careerTrendTitleReview.test.mjs
php artisan test --filter=CareerTrendSettingsTest
php artisan test --filter=CareerTrendResearchTest
php artisan test --filter=CareerTrendWorkspaceTest
```

Live acceptance: save a customized Title instructions value; verify the language selector is gone; create a test draft; confirm the title reflects the evidence rather than a generic date label. For draft #52 open Review draft, inspect exact duplicate fields, use Improve with AI if eligible or edit the indicated field(s) and save. Reopen/refresh details and confirm the blocking fields are empty before approval and release. A valid duplicate, safety or quality hold must not be bypassed.
