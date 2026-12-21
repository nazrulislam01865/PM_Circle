# PMwaypoint: named-screen comparison and access regression

Compared the supplied Growth prototype to the local build from Archive(20261221-131627).zip. Chromium rendered both at equal viewport width, device scale 1 and light mode. Checks include headings, layout landmarks, horizontal overflow and uncaught JavaScript errors. Screen captures were reviewed in addition to automated checks. This is not a claim of identical full-page pixels: real data, actions, text and access rules intentionally differ.

Browser: 42/42 page/state loads passed; 18/18 signed-out protected entries reached sign-in; 3/3 synthetic member logins succeeded.

| Screen/state | Access | Route | 320 px | 390 px | 1440 px | Documented distinction |
|---|---|---|---|---|---|---|
| policy-center | guest | /terms?view=policies | Pass | Pass | Pass | Prototype navigation order and five policy destinations; production copy and support link replace demo notices. |
| terms | guest | /terms | Pass | Pass | Pass | Actual Terms and Conditions, including its section index and anchors; not fictional legal text. |
| privacy | guest | /privacy | Pass | Pass | Pass | Actual privacy policy and table of contents, retaining policy links and section cards. |
| refund | guest | /refund-policy | Pass | Pass | Pass | Real refund policy title and terms; shorter real heading wraps differently from demo. |
| cookies | guest | /terms?view=browser-data | Pass | Pass | Pass | Real browser-storage guidance, not a destructive simulated clear-demo-data action. |
| payment | guest | /how-to-purchase | Pass | Pass | Pass | Actual payment/access guide and keyboard-accessible Membership / AI Refill tabs; no simulated purchase. |
| complaints | guest | /contact?view=support | Pass | Pass | Pass | Guest form requires name, email, subject and message; no fake request number or private history. |
| resume-entry | guest | /ai-resume-assistant?view=builder | Pass | Pass | Pass | Guest explanation and real login/register links; production copy and real guide link remain. |
| growth | member | /dashboard?growth=overview | Pass | Pass | Pass | Signed in only; real member name, next lesson, scores and history change line wrapping and cards. |
| my-profile | member | /settings/profile?view=owner | Pass | Pass | Pass | Owner entry resolves to eligible member profile; real identity, skills and privacy settings. |
| my-learning | member | /dashboard/learning/my-learning | Pass | Pass | Pass | Authenticated course tabs and real progress and notes; populated course versus empty demo. |
| ai-usage | member | /membership?view=usage | Pass | Pass | Pass | Owner’s real credits and receipts; no fake provider calls, prices or plan-switch simulations. |
| resume-owner | member | /dashboard/resume-assistant | Pass | Pass | Pass | Owner’s profile and résumé, not fictional documents; build/edit/import remain private. |
| complaints-member | member | /help-center/contact | Pass | Pass | Pass | Authenticated form uses the real intake and private request tracker. |

## Visual measurements

Heading coordinates in CSS pixels (project minus reference). Differences can reflect real content. Zero deltas do not establish full visual identity.

| Screen/state | 320 px: Δx/Δy | 390 px: Δx/Δy | 1440 px: Δx/Δy |
|---|---|---|---|
| policy-center | 0 / 28 | 0 / 4 | 0 / -8 |
| terms | 0 / 28 | 0 / 4 | 0 / -8 |
| privacy | 0 / 28 | 0 / 4 | 0 / -8 |
| refund | 0 / 28 | 0 / 4 | 0 / -8 |
| cookies | 0 / 28 | 0 / 4 | 0 / -8 |
| payment | 0 / 28 | 0 / 4 | 0 / -8 |
| complaints | 0 / 28 | 0 / 4 | 0 / -8 |
| resume-entry | 0 / 32 | 0 / 8 | -70 / 0 |
| growth | 0 / 0 | 0 / 0 | 0 / 0 |
| my-profile | 0 / -3 | 0 / -3 | 0 / -2 |
| my-learning | 0 / 0 | 0 / 0 | 0 / 0 |
| ai-usage | 0 / -8 | 0 / -8 | 0 / -8 |
| resume-owner | 0 / -2 | 0 / -2 | 0 / -2 |
| complaints-member | 0 / -8 | 0 / -8 | 0 / -8 |

## Interaction and boundary checks

26/26 browser interactions passed (two widths); 0 uncaught JavaScript errors. Includes policy links, article anchors, keyboard-triggered FAQ and purchase guide tabs, guest résumé sign-in, member AI usage refresh/receipts, and authenticated complaint persistence against a disposable local database. No real customer data, outgoing mail, provider calls or payments. Nothing deployed.

- 320 px: original homepage excluded from scope-specific mobile wordmark override: Pass.
- 390 px: original homepage excluded from scope-specific mobile wordmark override: Pass.
- 1440 px: original homepage excluded from scope-specific mobile wordmark override: Pass.

## Chrome, expected differences and safety

- Mobile navigation: 28/28 captured states matched the prototype bottom-bar height, tab labels, horizontal positions and widths. Guest mobile wordmark text and width: 16/16 matches.
- On a 320 px guest screen, the real sign-in and registration actions wrap rather than clipping a control at the right edge as the demo does. At 390 px, guest navigation fits on one row. The existing homepage/global desktop branding remains unchanged.
- Production legal copy, navigation anchors, profile data and enrollment state can change line wraps and card heights. The guest résumé introduction uses production copy instead of the prototype-only badge text; its title follows the same responsive structure but can sit at a different x-coordinate.
- The reference role switch, demo control badge, simulated checkout and fictitious usage records are deliberately not copied. Payment/refund terms come from the app, not the placeholder prototype.


Pass means the named route displayed the expected screen and primary landmark with the expected access and no page errors or horizontal document overflow. It does not certify every link, external action, possible content length, or full-page pixel equality. Published legal text, actual account state, permissions, data-driven content and custom branding can differ.

## Automated integration and regressions

- Production client and SSR builds (`npm run build:ssr`) and TypeScript (`npm run types:check`) were run from the packaged source with locally locked dependencies. The archive had a missing build helper referenced by the existing npm command and stale macOS runtime caches. The exact compatible homepage CSS helper was restored; host-specific cached files are not shipped. Existing homepage content is unchanged.
- Identical-command JavaScript regression comparison: baseline 1,100 passed / 386 failed; candidate 1,103 passed / 384 failed. No new failure names.
- Matched Laravel regression families: baseline 60/65; candidate 65/70. Including the new policy and career access tests, candidate 70/75 (1,710 assertions). The same five inherited failures remained: three Resume Assistant access/extraction tests receive an existing redirect in this test configuration; two completed-course cases expect the legacy `snapshot.metrics.courses` shape.
- Additional targeted evidence: 16/16 policy/help interactions at 390 and 1280; 12/12 résumé and Usage actions at 390 and 1280; keyboard navigation across 18 My Growth/My Learning tab states, real cue-card removal, persistence and focus return; owner Profile action controls fit and navigate at 320, 390 and 1440. No real provider or payment interaction was run.
- Only the named guest mobile screens opt in to the prototype wordmark when no custom brand is configured. The existing desktop brand and the existing homepage are preserved, including original mobile branding. The mobile rail geometry matches at the compared phone widths. At 320 px, real guest authentication actions may wrap instead of clipping as in the demo.
- Laravel route lists match exactly with the same local configuration before and after changes. No migration, database-schema, admin or live site changes. The [changed-file manifest](REQUESTED_PROTOTYPE_PAGES_CHANGES.md) lists every added or changed path.

## Stage this release

Use the host’s real configuration and persistent uploads; install dependencies from the lockfiles and rebuild with `npm run build:ssr`. Do not reuse another environment’s `bootstrap/cache`, `public/build`, `public/hot` or compiled SSR files. The source archive intentionally excludes those outputs, workspace dependencies, temporary databases, and QA account data. It is a review handoff, not a deployment.
