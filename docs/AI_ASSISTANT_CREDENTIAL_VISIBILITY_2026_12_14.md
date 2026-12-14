# Assistant credential visibility and recovery

Base: user-uploaded Archive(5).zip. The previous health-independent frontend helper and its compiled bundle are present in this archive. The precise reason for the three absent production/local keys cannot be determined from the source archive without the running application's registry data.

## Changes

- The Resume and Interview settings receive the full saved credential inventory from the same service as API Key Management, rather than limiting the query to matching service slots before rendering. Course connection options also return the complete registry with a structural eligibility reason.
- The backend computes structural eligibility (enabled, active provider profile, matching adapter, compatible routing pool, non-image-only) separately from historical health. All compatible failed, untested and recovered keys are selectable, with a Test required label where appropriate.
- The shared dropdown displays unavailable saved keys with an explicit disabled reason; they are not silently omitted. Compatible keys are listed first. Private extraction and image-only credentials remain ineligible for general text operations. No raw secret is returned.
- Add Refresh saved keys and inventory counts. Refresh reads saved metadata only, does not issue a paid AI request or modify the database. The Course refresh is disabled during unsaved edits to avoid losing them.
- The existing exact-key/model diagnostic and save validation are retained. A previously failed test does not exclude an otherwise compatible key. Corrected keys can be verified and then assigned. Provider cooldowns, unknown outcomes, pricing, budgets and credential verification remain enforced. No change to runtime AI execution or other modules' permissions.

## Verification

- 72 standalone PHP eligibility checks using the actual service and provider configuration passed.
- 9 targeted Node regression checks (credential recovery and model management) passed. Across 16 selected tests, 14 passed and two existing layout/usability assertions also fail in the original archive.
- PHP syntax, TypeScript transpilation and strict standalone helper type checking passed. An additional Laravel regression covering the four named synthetic credentials and disabled/private-key protection is included, but cannot run without installed dependencies and database extensions. No live API or actual application browser verification.

## Apply

Extract patch at the Laravel project root. Run `php artisan optimize:clear`, `npm run types:check`, `npm run build`, then reload the settings page with the browser cache bypassed. For a full project copy, install dependencies first. The full archive deliberately excludes public/build, runtime caches/logs and macOS metadata; generate a fresh frontend bundle. No database migration needed.

Run `php artisan test --filter=AssistantModelManagementTest` locally. Use `php tests/Regression/assistantCredentialEligibilityCheck.php` and `node --experimental-strip-types --test tests/Regression/assistantCredentialRecovery.test.mjs tests/Regression/assistantModelManagement.test.mjs` for isolated checks.

If keys are still absent, run the following read-only query in the actual project's environment. It returns no secret or encrypted value:

```bash
php artisan tinker --execute='dump(DB::table("ai_workspace_credentials as c")->leftJoin("ai_workspace_providers as p", "p.id", "=", "c.provider_id")->orderBy("c.id")->get(["c.id", "c.name", "c.slot", "c.enabled", "c.health_code", "p.name as provider", "p.adapter", "p.status as provider_status"]));'
```

A key that is not in this result cannot be recovered merely by changing the dropdown. A genuinely disabled key, inactive provider, incompatible routing pool or unregistered model must be corrected explicitly. Do not manually mark failed tests as successful or flush the entire Redis database.
