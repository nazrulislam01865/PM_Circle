# PMwaypoint Project Audit

## Central typography verification

See the [guide typography audit and browser verification](CENTRAL_TYPOGRAPHY_QA.md) for the shared roles, scopes and measured page coverage.

## Public layout, Community cards and Milestones

See the [combined release QA](PUBLIC_LAYOUT_AND_COMMUNITY_QA.md) for the public Courses, AI, and Community layout changes, dashboard cards, and private Milestones link.

## Signed-in Learning layout cleanup

[Learning navigation QA](LEARNING_NAVIGATION_QA.md) covers My Learning, Browse Courses, and Saved Courses. The shared member shell and public pages retain their existing behavior.

## Current signed-in layout

The existing member header, sidebar and configured footer now cover the previously separate authenticated Growth screens. See [scope and verification](MEMBER_NAVIGATION_QA.md). Guest pages, editorial generation, and live deployment were not changed.

## Current public section controls

See [admin edit locations, boundaries and generation exclusion](PUBLIC_STATIC_SECTION_CONTROLS.md), [verification](PUBLIC_STATIC_SECTION_CONTROLS_QA.md), and [changed files](PUBLIC_STATIC_SECTION_CONTROLS_CHANGES.md). This adds static connections, not a redesign of page bodies or a change to backend generation.

## Mobile prototype and central styling

A separate pass on the previous delivered ZIP centralizes the remaining role values and adjusts the mobile More menus without redesigning desktop or unrelated pages. See [design controls](MOBILE_CENTRAL_STYLING.md), [verification](MOBILE_CENTRAL_STYLING_QA.md), and [changes](MOBILE_CENTRAL_STYLING_CHANGES.md).

## Latest named prototype pages (Archive 20261221-131627)

[Scope and access audit](REQUESTED_PROTOTYPE_PAGES.md) distinguishes public entries from authenticated workspaces. Existing layouts outside the named work and production data are untouched. See [verification](REQUESTED_PROTOTYPE_PAGES_QA.md) and the [file manifest](REQUESTED_PROTOTYPE_PAGES_CHANGES.md).

**Audited ZIP:** `PMwaypoint-Final-Staging.zip`  
**ZIP SHA-256:** `3261c6a12767727a3c0e3ab80d1da4aa9a63148f1f9e1ed639db352e914bc5b1`  
**Environment:** Isolated local/staging QA; not deployed.

**Base:** `Archive(20261221-084837).zip`  
**Base SHA-256:** `0dc94a788c383364003f31c9eb5814f49565b0700a97cb26ddee9109115e7f4c`  
**Reference:** [PMwaypoint Growth prototype](https://pmwaypoint-growth-prototype.md-islam-aminul.chatgpt.site/) and the supplied Frontend Design Discovery Master Specification.  
**Status:** Tested staging handoff. No Git push or production deployment.

## What is included

| Surface | Treatment | Existing behavior or intentional boundary |
|---|---|---|
| Existing and new public/member/auth UI | Shared prototype theme, font families, responsive type roles and control dimensions | Local Space Grotesk and Noto Sans Bengali; legacy styling for admin, admin sign-in, error screens and standalone Coming Soon remains separate. |
| Homepage | Existing page layout, source component and backend controller retained; shared UI styling and the requested mobile navigation update apply | The prototype homepage was not swapped in. Homepage source is byte-identical to the supplied ZIP. |
| Courses | Catalogue, detail and syllabus, My Learning, saved and completed views, private Highlights & Notes, lesson reader, and certificate | Routes, enrolment, membership access, quiz checks and progress remain application-backed. No standalone exam prototype was supplied; the working exam simulator was not replaced. |
| Careers | Résumé entry/import and field conflict review, Interview preparation flow, supporting design states | Uses existing signed-in owner checks and extraction, catalog, session and review actions. No mock result is silently stored. The existing public résumé marketing page remains available; the builder entry is at `/ai-resume-assistant?view=builder`. |
| AI | AI at PMwaypoint overview and private AI Usage | Shows published project items and opens actual module workflows. AI usage reflects real account records. Prepared example answers and scores were removed. No provider call or private admin preview was added. |
| Membership and billing | Checkout review, status, billing history and support pages | Owner-scoped data, existing permissions and read-only checkout when no merchant is configured. No payment, receipt or membership is manufactured. |
| Growth and search | Approved workspace links, continue-learning card for real progress, unified removal via existing bookmarks and native prototype search filter | Existing private profile and content visibility is retained. No private records are added to public search. |
| Guest Community and policies | Original prototype Community photograph; policy navigation for existing real pages | Photograph is guest-only. Legal content remains from the existing publishing system. No fabricated policies or standalone legal hub were added. |
| News & Insights | Shared theme applied to both existing readers | AI presentation permissions and publishing logic were not changed in this pass. |
| Navigation | Guest and Growth mobile rails, More dialog, signed-in menu, account and search | Prototype mobile tab sequence and accessible controls. Existing route visibility, desktop homepage and dedicated admin/launch layouts retained. |
| Admin / Coming Soon | No application-side redesign | Admin workspace and standalone launch assets are preserved. |

## Shared design controls

Core colors and actual fonts live in `resources/css/pmw.css`. Shared dimensions, responsive text roles, and mapping of existing public/member styles live in `resources/css/pm-frontend-brand.css`. This is centralized at source level, not a new admin setting. Modify the shared role to change standard titles, body text, or common control heights/spacing. Deliberately distinct design roles exist for printed content, editorial artwork, native controls, and other nonstandard layouts. Semantic state colors are separate from brand colors.

## Verification and boundaries

- Production build, TypeScript, local application tests, and browser coverage are documented in the release verification note below.
- Public and member flows use the real application data model. The prototype's demo persona switch, browser-local demo data, fabricated billing outcomes and standalone admin demonstrations are not ported.
- Visual comparisons and layout checks cover representative reference components and states, not a claim that every full screen matches pixel for pixel. Existing shell, live-data text, legal wording, entitlement-locked views and empty states can intentionally differ from the demo.
- Live payment, outgoing mail, real AI provider transactions and live PostgreSQL/Redis were not exercised or changed.
- Route definitions and database migrations are unchanged in this review. The previously missing homepage post-build helper, already referenced by the supplied package, is restored. Do not deploy compiled assets from the original ZIP over a fresh build.

## Review and rollback

1. Unzip into a fresh local or staging checkout, not over the live site. Use the project's PHP 8.4/Node 24-compatible environment, install from the included lockfiles and provide your staging environment configuration. The source archive intentionally excludes dependencies, generated assets, credentials and test databases.
2. Run `npm ci`, `npm run build` and `npm run types:check`. Run tests against a disposable database.
3. Open the main homepage and the changed pages above at phone and desktop widths. Verify the protected member routes with separate accounts and an entitlement-appropriate fixture. Confirm admin sign-in still uses the prior theme and the Coming Soon page keeps its standalone appearance.
4. Compare `docs/PMwaypoint-Prototype-Redesign-Manifest.json` against the original ZIP. It lists the changed and added source paths with hashes. There is no broad legacy-code cleanup. The original archive remains the rollback source; review each subsequent removal separately.

### Final release verification

| Gate | Final result |
|---|---|
| Production build and TypeScript | Passed. The standard build emitted the homepage CSS asset. |
| Full Laravel suite vs preceding review ZIP | 936 tests: 847 passed, 78 inherited failures, 5 inherited errors, 6 skips; 18,123 assertions. The preceding review ZIP had the same failing/error test identities. No new Laravel failure was detected. |
| Full Node regression suite vs preceding review ZIP | 1,486 tests: 1,104 passed, 382 inherited failures. No new failing check; one previous failure now passes. |
| Launch-mode checks | 9 passed; 130 assertions. No route file was changed. |
| Core mobile | 34 named screen states at each of two widths (68 checks), plus focused checks on learning, career, AI, membership and support. See the mobile coverage matrix. |
| Guest mobile nav | Checked 320, 360, 380, 390, 520, 768, 800, 801, 1024 and 1440 px. Matching mobile labels/glyph paths, 62px rail, More panel width/card count, keyboard dismissal, focus restoration, preserved scroll, correct desktop breakpoint, and no horizontal overflow. |
| Signed-in mobile nav | Isolated reference pixel comparison matched the rail at seven mobile widths, excluding the prototype's demo overlay. Keyboard, route-prefix and visibility checks passed. |
| Homepage protection | Retained source and content dimensions. Desktop composition matched the preceding review package. The mobile screenshot difference was confined to the edited sticky header, not homepage body geometry. |
| Actual actions | Local authentication, native Search filter, and unified unsave of article/community/challenge tested with disposable real Laravel records and an isolated database. No new bookmark store. |

The full suites were not wholly green before this work. Existing failures include old source-contract expectations, missing historical helper files, runtime extension differences in isolated subprocesses, and pre-existing application assertions. They are not hidden or treated as passing. No live email, external AI call, real payment, production environment or deployment was exercised. The visuals use real records and preserved production flow; full-page pixel identity for every state is not asserted.

### Last visual verification pass

- The final compiled build rechecked all 34 core mobile screen states at 390 and 520 pixels: 68 successful page checks with no browser errors or horizontal overflow.
- Daily Challenge features prefer the real published cover; the designated decorative fallback uses the exact reference asset when no cover is available. Its tested image box and duration type match. Newsroom's 16:9 lead art and the Community introduction gap match the tested reference measurements.
- Profile professional background uses the reference section order with the existing field-level privacy rules and retained additional details. Checked at 320, 390 and 1280 pixels; no horizontal overflow.
- Refined the authenticated course content rail, reader toolbar/outline, learning actions, certificate typography, career workspace tabs and interview feedback styling. Mobile course and career comparisons used actual application controls and separate test fixtures.
- Sign-in, signup and recovery use the shared brand violet and approved hero type roles. Compared at 320, 390 and 1280 pixels in light/dark; real verification, consent, existing promotional chrome and the approved type scale are not replaced by the prototype's simulators.
- Final AI and billing comparisons checked their measured mobile typography, control and card spacing. Usage, billing, course and career data remain real and access-controlled.
- No universal full-page pixel identity claim: actual records, existing approved site chrome, authentication/entitlements, and the supplied design guide's 28px mobile page heading (where the demo renders 38px) are maintained. This is a staging handoff; production infrastructure and integrations remain out of scope.
