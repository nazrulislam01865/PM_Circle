# Membership tabs and central AI allowance update

Base: Archive(10).zip. This is a replacement-file patch, not a full project. No migration or new dependency.

## Changes
- Signup durations and Module access opt into the existing shared workspace tab design, with semantic icons, standard control typography, transparent background and blue underline. Tab changes remain client-side.
- Plus/Pro monthly member credits read the currently effective version in ai_plan_allowances. Both editors publish through the shared policy helper; scheduled policies and issue/complimentary flags are preserved. Module access saves check both matrix revision and effective allowance revision in the transaction. Free starter credits remain one-time through the existing wallet grant service. The matrix's historic paid token copies are not used to determine paid grants.
- The existing wallet, tariffs, reservations, limits, settlement and refill payment controls remain in place. Member credits are not raw model tokens. Already-issued/purchased balances are not clawed back; existing cycle logic can top up increases. Reductions do not remove already-issued credits. A future scheduled allowance may supersede a current edit. First publication still activates the approved matrix.
- Before executing queued member AI work, re-evaluate the current membership, feature availability and entitlement. Existing consent and ownership checks are retained. Additional guards cover legacy learning paths, course starting point, saved courses, community media and logged-in PMP public sample payload when review is disallowed. Public guest sample remains public.

## Local installation
Back up current changes and apply this ZIP at project root. Run `php artisan optimize:clear`, `npm run types:check`, `npm run build`, then `php artisan queue:restart`. Run `php artisan test --filter='ModuleAccessTest|MembershipValidityTest|InterviewAiReviewTest'` using a separate test database. Verify paid cycle issuance, free starter and refills, plan expiry, queued denial/credit release, admin save and stale edit rejection before production deployment.

## Verification and limits
- 36/41 selected Node source regression checks passed. The five remaining failures also occurred on the original archive: legal navigation, admin section icons, career report instructions, shared CSS import contract, member feed scope.
- SharedAssistantAllowanceCheck.php: 21/21 standalone checks passed.
- Isolated Chromium CSS fixture at 390/768/1440px: both active tab styles transparent, 14px typography, square corners and 3px blue underline. Not a running Laravel page.
- PHP syntax and TypeScript transpilation checks only; full Laravel tests, type checking, production build and runtime integration are not verified in this environment (dependencies unavailable).
- This is not certification of all 38 feature permissions. Profile privacy/onboarding, standalone scenario-level distinctions, public previews and all embedded wallet displays are not independently covered. Existing safety and account access controls are intentionally retained. No production changes were made.
