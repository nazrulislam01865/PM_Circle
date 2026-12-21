# PMwaypoint mobile screen and centralized token QA

Baseline: previously delivered Archive(20261221-131627) prototype-page ZIP. Compared the compiled candidate with the freshly retrieved PMwaypoint Growth prototype at 320, 390, 520 and 768 CSS px. Desktop regression uses the same disposable source database, fixed browser time and 1440 px viewport for both builds. No live service or customer record was used.

## Results

- 108/108 screen and substate checks passed at the mobile widths.
- 320px: 27/27, 390px: 27/27, 520px: 27/27, 768px: 27/27.
- 24/24 guest requests for private entry points redirected to sign-in.
- 16/16 Explore/More dialog checks passed for keyboard open, correct link, Escape, focus return and no horizontal overflow.
- 26/26 isolated interaction checks passed; 0 uncaught interactions errors.
- Desktop: 14/14 screenshot pairs were exactly pixel-identical; 14/14 had identical measured heading, navigation and chrome structure.

## Screen matrix

| Screen or substate | Role | 320px | 390px | 520px | 768px |
|---|---|---|---|---|---|
| policy-center | guest | Pass | Pass | Pass | Pass |
| terms | guest | Pass | Pass | Pass | Pass |
| privacy | guest | Pass | Pass | Pass | Pass |
| refund | guest | Pass | Pass | Pass | Pass |
| cookies | guest | Pass | Pass | Pass | Pass |
| payment | guest | Pass | Pass | Pass | Pass |
| complaints | guest | Pass | Pass | Pass | Pass |
| resume-entry | guest | Pass | Pass | Pass | Pass |
| resume-descriptive | guest | Pass | Pass | Pass | Pass |
| growth | member | Pass | Pass | Pass | Pass |
| my-profile | member | Pass | Pass | Pass | Pass |
| my-learning | member | Pass | Pass | Pass | Pass |
| ai-usage | member | Pass | Pass | Pass | Pass |
| resume-owner | member | Pass | Pass | Pass | Pass |
| complaints-member | member | Pass | Pass | Pass | Pass |
| growth-activity | member | Pass | Pass | Pass | Pass |
| growth-progress | member | Pass | Pass | Pass | Pass |
| growth-saved | member | Pass | Pass | Pass | Pass |
| growth-milestones | member | Pass | Pass | Pass | Pass |
| learning-saved | member | Pass | Pass | Pass | Pass |
| learning-completed | member | Pass | Pass | Pass | Pass |
| learning-notes | member | Pass | Pass | Pass | Pass |
| profile-activity | member | Pass | Pass | Pass | Pass |
| profile-learning | member | Pass | Pass | Pass | Pass |
| profile-background | member | Pass | Pass | Pass | Pass |
| profile-guest-preview | member | Pass | Pass | Pass | Pass |
| resume-import | member | Pass | Pass | Pass | Pass |

## Mobile navigation and visual notes

- 16/16 More opens lined up with the reference’s column widths and included every production counterpart to the prototype card titles.
- The demo account switch and synthetic actions are excluded. App links retain guest/owner permissions and do not expose private records.
- The guest résumé uses real introductory text; at widths where the three-part introduction flexes, line breaks can differ from the prototype copy.

| Measured mobile screen | Heading offset (project − reference) by width |
|---|---|
| policy-center | 320px: 0x/-8y, 390px: 0x/-8y, 520px: 0x/-8y, 768px: 0x/-8y |
| terms | 320px: 0x/-8y, 390px: 0x/-8y, 520px: 0x/-8y, 768px: 0x/-8y |
| privacy | 320px: 0x/-8y, 390px: 0x/-8y, 520px: 0x/-8y, 768px: 0x/-8y |
| complaints | 320px: 0x/-8y, 390px: 0x/-8y, 520px: 0x/-8y, 768px: 0x/-8y |
| resume-entry | 320px: 0x/-4y, 390px: 0x/-4y, 520px: 0x/-4y, 768px: -70x/-18y |
| growth | 320px: 0x/0y, 390px: 0x/0y, 520px: 0x/0y, 768px: 0x/0y |
| my-profile | 320px: 0x/0y, 390px: 0x/0y, 520px: 0x/0y, 768px: 0x/-2y |
| my-learning | 320px: 0x/0y, 390px: 0x/0y, 520px: 0x/0y, 768px: 0x/0y |
| ai-usage | 320px: 0x/-8y, 390px: 0x/-8y, 520px: 0x/-8y, 768px: 0x/-8y |
| resume-owner | 320px: 0x/-2y, 390px: 0x/-2y, 520px: 0x/-2y, 768px: 0x/-20y |

## Central control mutation verification

Temporarily overridden CSS custom properties were read through computed styles and restored without saving changes. Each row samples that screen’s heading or content font and one relevant input, button or tab; it does not claim every control is identical.

| Screen | Font responds | Heading size responds | Control size/shape responds |
|---|---|---|---|
| policy-center | Pass | Pass | Pass |
| terms | Pass | Pass | Pass |
| privacy | Pass | Pass | Pass |
| refund | Pass | Pass | Pass |
| cookies | Pass | Pass | Pass |
| payment | Pass | Pass | Pass |
| complaints | Pass | Pass | Pass |
| resume-entry | Pass | Pass | Pass |
| growth | Pass | Pass | Pass |
| my-profile | Pass | Pass | Pass |
| my-learning | Pass | Pass | Pass |
| ai-usage | Pass | Pass | Pass |
| resume-owner | Pass | Pass | Pass |
| complaints-member | Pass | Pass | Pass |

## Desktop before and after

| Screen | Changed pixels in first viewport | Computed heading/chrome remains same |
|---|---:|---|
| policy-center | 0 | Pass |
| terms | 0 | Pass |
| privacy | 0 | Pass |
| refund | 0 | Pass |
| cookies | 0 | Pass |
| payment | 0 | Pass |
| complaints | 0 | Pass |
| resume-entry | 0 | Pass |
| growth | 0 | Pass |
| my-profile | 0 | Pass |
| my-learning | 0 | Pass |
| ai-usage | 0 | Pass |
| resume-owner | 0 | Pass |
| complaints-member | 0 | Pass |

- Menu token mutation: the sampled menu text, title and brand computed styles responded in 16/16 opens.
- Existing résumé information page remains separate from the guest builder. Its route, visual stability and description were checked, not treated as a separate perfect prototype match.

## Comparison boundaries

The actual policies, identity, course progress, credit/receipt data, authentication controls and real support fields stay authoritative. The published prototype uses a demo role selector, synthetic policy text, sample plan data and non-sending forms; those are not copied into the application. The screenshots demonstrate the relevant structure and intentional differences, not a full-page pixel identity claim for production data.
## Sealed build and unchanged scope

- Client production build, server-rendered build, and TypeScript passed. The sealed candidate's source hashes remained unchanged during the build.
- JavaScript regression run using the same command and runtime on both source versions: baseline **1,103 passed / 384 inherited failures**; final **1,106 passed / 383 inherited failures**, no new failing test names. Two new checks assert the master design declarations are consumed, not redefined by individual feature stylesheets.
- Focused Laravel feature tests: **20/20 passed, 532 assertions**. Includes the signed-in growth workspace, owner profile and privacy, résumé and usage access, actual support workflow and published policy routes.
- Route registration and middleware listing matched byte for byte in normal test mode; all packaged application, route, configuration and migration source bytes remain from the baseline. No production deploy or external services exercised.
- Live token probes deliberately change central CSS properties on a disposable page and check the actual rendered components. They do not change saved settings or user data.
- Existing archived source and the earlier baseline ZIP are untouched. Install with the original lockfiles and regenerate client and SSR assets using the target staging configuration.

## Visual review files

- [Mobile prototype vs project, 390 px](mobile-central-qa/mobile-prototype-vs-app-390.webp)
- [Desktop before vs after, 1440 px](mobile-central-qa/desktop-baseline-vs-candidate-1440.webp)

Screenshots contain only a synthetic QA account and fixture data. The report records coverage at additional widths even though the compact images show one representative phone and desktop size. Sample user names, real account actions, published text, module visibility, and mobile wrapping at the narrowest width are deliberately not treated as demo data to copy.

- Protected-page regression: Home, Daily Challenge, Newsroom, Community, Courses, AI Overview, and admin sign-in matched the old full viewport at 1440px and the checked page body at 390px. The existing desktop Explore dialog separately matched the previous 620×766 capture pixel for pixel.
