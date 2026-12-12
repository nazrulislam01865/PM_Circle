# Career Trends one-click generation and duplicate review

## Observed failure
Draft #47 had 2/2 eligible sources, 21 returned links, three structured candidates, one outside the 30-day window, and 1,244/4,096 output tokens. It failed in report validation, not research. The existing execution service threw `TREND_REPEATED_CONTENT` before completing a draft. Draft #42 also showed a previous low self-assessment failure.

## Changes
- Test generation is a direct, idempotent action with only a slot key. The saved policy selects live research or the existing verified-source selector. Old client-supplied focus and manual source fields cannot override this endpoint. The separate manual report/verified-source workflows remain available where already supported.
- Research gets a bounded list of recent report titles to seek a distinct evidence-supported angle, without banning recurring keywords or imposing new source restrictions.
- Generation asks the configured model for an evidence-specific headline and distinct summary. Exact normalized title/summary matches compare full stored values within the configured history window (rather than truncated prompt snippets), excluding the current draft.
- If an otherwise valid, safety-screened, quality-passing response matches recent content, keep the encrypted candidate as a private pending-review draft and record a review warning. A matching approved or published report prevents approval or release; two unapproved drafts do not deadlock one another. The approval and release transactions serialize via the Career Trends settings row. A corrected draft can be saved and reviewed again. Existing source and safety checks remain in place.
- When quality falls below the configured minimum, a confirmed retry reuses evidence and includes bounded previous criterion scores and assessment feedback. No thresholds, source dates, model selections, credentials, or budget caps are changed. Genuine insufficient evidence, invalid content, safety rejection, or low assessment can still block generation.
- Previously failed drafts need a new eligible retry; no historical results are fabricated. Generated frontend assets must be rebuilt.

## Verification
Executed: all 411 application PHP syntax checks; 39 standalone research/evidence checks; 19 provider safety assertions; 20 standalone generation checks; 24 of 25 combined Career Trends Node regression checks (one existing Daily Challenge controller assertion is stale); TSX transpile syntax check. Added database-backed feature tests for duplicate retention, approval blocking, revision/release, complete summary comparison, self-exclusion, and ignored legacy manual input. Full Laravel tests and frontend build require installed vendor/node dependencies; live AI generation requires the configured connection. No migrations or new dependencies.

## Deployment
Apply the changed-files patch to the existing source tree, run `php artisan optimize:clear`, `npm run build`, and `php artisan queue:restart` (or restart the actual Horizon/Supervisor worker service according to the environment). Run `php artisan test --filter=CareerTrendResearchTest` and `php artisan test --filter=CareerTrendWorkspaceTest` against a test database, never a production database. Verify a new test draft and retry #47 if eligible. Confirm source policy, safety, quality and human approval before release.
