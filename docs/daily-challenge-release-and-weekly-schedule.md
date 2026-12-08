# Daily Challenge: release approved test drafts and weekly scheduling

Base: Archive 6.zip (December 8, 2026).

## Release workflow

Generate a test draft, review the content and save/approve. Approved test drafts remain private until an administrator chooses Release, selects an eligible date and submits Schedule draft or Publish now (when today's configured time is due, the discussion window is open and any required cover is ready). The draft ID and AI request history are retained. The original test slot cannot be published directly. Release uses the existing settings-row lock, approved reviewer, completed generation status, template checks, cooldown guard and unique slot. Publication uses the existing publisher. A date that already has a request or challenge is not overwritten. Automation must be enabled for publication; an approved scheduled draft waits for automation/cover prerequisites.

## Weekly schedule

The additive migration seeds frequency and ISO weekday options in the existing master_data_options table. Existing settings and labels are preserved. The weekday is stored in workspace_rules JSON. Admin selects Weekly and a day; scheduler and manual release share WorkspaceRules::eligibleDay. Existing Every day and Monday-Friday frequencies continue to work. Changing the active schedule does not delete or move existing drafts; incompatible dates will not auto-publish. Historical recovery remains explicit. Master Data labels/order/availability can be edited; fixed identifiers cannot be changed.

## UI

Separate Drafts and Published tabs with server pagination, active-tab status filters, aligned generation controls, unbroken action labels, compact activity detail and reduced helper copy. Cover instructions remain conditional and the Career Trends cover component is unaffected. No provider, credential or pricing changes.

## Apply from the PM_Circle root

```sh
unzip -o "$HOME/Downloads/PMwaypoint-Daily-Challenge-Release.zip" -d "$PWD"
php artisan optimize:clear
php artisan migrate --force
node --test tests/Regression/dailyChallenge*.test.mjs
php tests/Regression/DailyChallengeTemplateCheck.php
php tests/Regression/DailyChallengeModelCheck.php
php artisan test --filter=DailyChallengeReleaseScheduleTest
npm run types:check
npm run build:ssr
```

Back up database and source before deployment. Restart the actual queue workers and PHP process using the existing deployment procedure; verify scheduled commands remain registered. No seed command or destructive migration is required.

## Verified in the editing environment

39/39 focused Node source regression tests, 34/34 standalone template assertions, 27/27 standalone model assertions, all 9 modified PHP files syntax checked, both modified TSX files transpile without syntax errors. Added Laravel feature tests for immediate release, duplicate dates, approval, cooldown, weekly selection and separate tabs. Fixed duplicate PHPUnit class namespace in the Admin test file. Laravel integration tests, full frontend type-check/build, visual browser checks and production generation/publication are not verified because the archive has no vendor or node_modules and no configured database.
