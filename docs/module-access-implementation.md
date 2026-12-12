# Module access implementation handoff

Apply this archive over the exact project source from Archive(9).zip. All files in this patch are complete replacements/new files, not snippets. Back up your working tree and database first. No vendor, node_modules, font assets, credentials, or compiled assets are distributed in the patch. The original project assets must remain in place.

## Configuration
Admin > Membership & billing > Module access. The approved 38-row matrix is the reset baseline. Save draft does not affect authorization; Review changes leads to explicit publication. Before first publication, legacy permission rules remain active. Subsequent publication changes the connected backend checks. Prices are fetched from existing plans/prices. No subscription durations or payment prices are overwritten. The token fields use the existing member credit units and allowance mechanism (0-100000); verify the intended token-to-credit accounting before publishing. Paid allowances are versioned, prior grants are preserved. Free starter grants use the existing idempotent grant mechanism. Free refills become eligible after publication, subject to existing payment and gateway rules.

## Important limits
This is a staging candidate, not a verified production release. All 38 rows are present, but not all are independently enforced end to end. Privacy and onboarding are not independently wired; account/profile restrictions require regression testing. Reporting remains available for safety. Scrum stays Coming Soon; the standard project scenario options do not create a new simulator. Exam analytics levels are not fully differentiated. A separate free preview lesson authoring workflow is not implemented. Some member pages still need matching locked states and direct route/alias coverage review. Existing AI allowance admin settings remain available and may diverge if edited separately. The new table records the last editor and a revision counter, not immutable audit history. No automatic production deployment or publication is performed.

## Verification
36 changed/new PHP files passed php -l. Eight changed/new TSX files passed syntax-only TypeScript transpilation. Ten isolated resolver checks with a stub database passed, including one snapshot read per resolver instance, baseline count, course tiers, interview options and refill eligibility. These are not Laravel runtime or browser tests. Composer is unavailable, dependencies are missing, offline npm install failed, and installed Node 22.16 is below the package requirement. Full build, typecheck, browser visual comparison, PostgreSQL migration and Laravel feature tests remain unverified. A feature test is included.

## Staging instructions
1. Overlay patch onto a clean checkout of the provided source; inspect git diff.
2. Install project dependencies with Composer and npm ci (use Node 22.18+ or supported Node 24). Run npm run types:check and npm run build.
3. Configure a staging database and separate test database. Run php artisan migrate on staging. Run php artisan test --filter=ModuleAccessTest using only the test database.
4. Run php artisan optimize:clear and restart the configured queue workers using your established process.
5. Compare the page against the approved prototype at desktop/mobile widths. Test draft/review/publish and two concurrent administrators. Test all member tiers, complimentary membership, expiry, AI requests/refills, direct URLs, ownership checks, course media and payment callbacks. Do not publish live or deploy to production until these checks and the remaining coverage gaps are resolved.
