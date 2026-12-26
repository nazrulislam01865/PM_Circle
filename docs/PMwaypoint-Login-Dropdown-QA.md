# PMwaypoint – Login stability, shared dropdowns and authentication artwork

## Scope and release base

This full project is based on the previously delivered `PMwaypoint-Public-Layout-Support-Editorial-Complete.zip` (SHA-256 `aa6409d1742c4da7f63f34ed66ec818621dc50bc3b2849560b087beacc59bd52`). The previous feature set, public entry point, assets, and existing migrations are retained. Nothing is deployed to a live server. No real user records or AI provider requests were used.

## Requested corrections

1. Password/OTP mode switching: keep the page rail, header, introduction and footer stationary while only the form card shrinks or expands. Do not alter the sign-in route, authentication, remember-me or error handling. Existing narrow-screen behavior is preserved.
2. Newsroom and Insights: replace native selects in the reader/listing and discussion filtering surfaces with the centralized `PMDropdown` component (the same control as Help & Support). Preserve enabled/disabled options, selected values, URL/query filters, sort, keyboard interactions and permissions. No new controls are added on a legacy reader that did not contain a dropdown.
3. Community: use that same selector for post type, topic and sort, comment sort, create/edit post type and topic. Preserve the backend's original values, draft state, and rules.
4. Admin-configurable authentication artwork: **Admin → Website & navigation → Site branding → Login & signup artwork**. Upload/replace/reset each image independently and save branding. PNG, JPEG, or WebP only, up to 2 MB, 32–4096 px per dimension; 1280 × 800 recommended. Defaults and missing-image fallback retained, and artwork remains hidden on the original mobile breakpoint. Existing branding authorization and revision conflict checks apply. Images reside in existing public branding storage, not in a code archive.

## Deployment notes

No new migration is required for these four changes. They reuse the existing `site_branding` content row and public branding upload storage. Preserve the production `.env`, database, app key, uploads and existing public storage link. The complete release includes the prior guest-support migration; check the actual production migration history before deployment. Deploy the matched client build and SSR bundle together, clear Laravel configuration/view caches and restart the relevant worker/SSR service according to the existing VPS runbook. Verify `/login`, `/register`, Newsroom, Community, and Admin → Site branding with appropriately authorized synthetic accounts. Do not enable billing, plan permissions or AI services simply to test UI.

The separate Word architecture guide documents the proposed future data-driven plan system. It is not implemented as part of this UI release, and there is no change to current plan rules, quotas or payment processing.

## AI request allowance follow-up

Admin → AI Management → Request allowances (or `/admin/ai/usage-management?tab=requests`) supports Free defaults and individual overrides. Set the feature/module, reset period (Daily, Weekly Monday, Monthly; Asia/Dhaka), maximum logical AI responses, optional output tokens, and reason. In the same screen select All members/New members, choose an individual and apply a personal rule. There is one selected period per scope. Zero disables requests for that scope. Feature permission is still governed by the published module-access policy.

New combined quota scopes: PMP / exam AI (explanation and follow-up), Course AI (starting point and lesson assistant; historic lesson-scoped Ask AI usage included), Résumé AI (analysis, rewriting and extraction). Individual feature limits and the all-member-AI ceiling continue to apply. Overrides replace only the same scope's Free default. The database stores the stable scope key in the existing policy table; the existing member/time/feature index supports bounded lookups under the same serialized member admission lock. Requests beyond a limit are denied before new provider work or credit reservation. Pending/unknown requests reserve capacity; completed ones count actual output tokens. Daily Challenge still queues automatic review only for the first response per member and challenge, with zero credit tariff. Editorial Newsroom/Insights and admin course generation are staff workspace costs, not Free-member reply allowances. This release does not activate payment, create automatic charges after a quota, or modify commercial tariffs. Wallet credit tariffs apply separately according to existing settings; explicit paid-overage product design would need different rules and user cost consent.

A response cap of 1 or 2 per day is the maximum admitted requests, not a guaranteed daily credit grant. Free members must still have feature access and sufficient wallet balance for metered PMP/course/résumé features. Free starter credits are presently one-time; an administrator may assign credits separately. Daily Challenge automatic review is explicitly zero-credit. The current code does not automatically charge cash after the allowance or introduce recurring complimentary credit funding; both would require separately approved billing product rules and cost-consent UX.

## Final QA and release evidence

| Check | Result |
|---|---|
| Full Laravel regression | Candidate: **1,093 / 1,146 passed**, 24,086 assertions, 43 inherited failures, 4 inherited errors, 6 inherited skips. Prior: 1,085 / 1,138 passed, 43 failures, 4 errors, 6 skips. No newly failing/error test identity. |
| Full JS regression | Candidate: **1,117 / 1,551 passed**, 434 inherited failures. Prior: 1,111 / 1,546, 435 failures. No new failure identity; one previously failing case now passes. |
| Login | 9 compiled Chromium viewport checks, 320px–1920px, stable page/card-top/footer geometry and scroll, no overflow or exceptions; 19 auth tests / 150 assertions. |
| Shared dropdowns | Community compiled interaction checks at 375px/1280px plus 8 border/surface style checks; 6 Laravel tests / 186 assertions and 7 JS checks. Editorial guest at 390px and signed-in desktop at 1440px; filters, keyboard, sorting, disabled options, no overflow/error; 3 Laravel tests / 107 assertions. |
| Login/signup artwork | 9 Laravel tests / 141 assertions; 8 actual compiled browser checks, including independent uploads, replace/reset, missing file fallback and mobile. |
| Member AI allowance module grouping | 7 central policy/directory tests / 142 assertions; 3 actual endpoint tests / 42 assertions; 2 JS quota message tests. Broader 82/83 with one baseline config test reproduced and independently passed with appropriate fixture AI setting. |
| Admin quota browser | 12/12 actual final compiled browser checks, including Free daily/weekly/monthly policies and output caps, All/New list and independent personal rule persisted after reload. |
| Full build | TypeScript, browser client, server-rendered build passed; manifest references resolved. |
| Clean extracted archive smoke | All nine `/home` launch-mode routes returned HTTP 200 (home, login, signup, help centre, both Newsroom pages, both Insights pages, Community). Existing migrations confirmed in isolated fixture. |

Evidence in `docs/qa/login-dropdown-dec26/` records the full regression comparison, actual browser checks, synthetic data screenshots and build fingerprints. The package's runtime files are byte-identical to the smoke-tested extraction; only final QA documentation and evidence were added after the smoke test. Inherited regression failures are not marked passed. This is local, isolated QA, not a live production sign-off. No production deployment or real provider spend took place.
