# PMwaypoint Project Page Coverage Matrix

## Central typography verification

See the [guide typography audit and browser verification](CENTRAL_TYPOGRAPHY_QA.md) for the shared roles, scopes and measured page coverage.

## Public layout, Community cards and Milestones

See the [combined release QA](PUBLIC_LAYOUT_AND_COMMUNITY_QA.md) for the public Courses, AI, and Community layout changes, dashboard cards, and private Milestones link.

## Signed-in Learning layout cleanup

[Learning navigation QA](LEARNING_NAVIGATION_QA.md) covers My Learning, Browse Courses, and Saved Courses. The shared member shell and public pages retain their existing behavior.

## Current signed-in shell and footer coverage

See the [member route, viewport and interaction checklist](MEMBER_NAVIGATION_QA.md). It distinguishes ordinary signed-in pages, already-correct member routes, guest views, and intentionally separate full-screen processes.

## Current static editor coverage

The [public-and-admin surface matrix](PUBLIC_STATIC_SECTION_CONTROLS.md) and [QA report](PUBLIC_STATIC_SECTION_CONTROLS_QA.md) describe latest independent controls, uploaded media, and default-render comparisons. Previous prototype coverage below is historical.

## Current mobile and desktop regression coverage

See the [screen matrix and measured comparison](MOBILE_CENTRAL_STYLING_QA.md) for current browser verification at four phone widths, same-data desktop checks, and live token mutation probes. The previous archive coverage remains available below.

## Current named prototype-page coverage

Use the [12-page public/member matrix](REQUESTED_PROTOTYPE_PAGES.md) and [current screen comparison and regression results](REQUESTED_PROTOTYPE_PAGES_QA.md). The broader staging coverage below is historical, not evidence for this archive.

**Audited ZIP:** `PMwaypoint-Final-Staging.zip`  
**ZIP SHA-256:** `3261c6a12767727a3c0e3ab80d1da4aa9a63148f1f9e1ed639db352e914bc5b1`  
**Environment:** Isolated local/staging QA; not deployed.

Compared the supplied published Growth prototype snapshot with the compiled staging copy in isolated Chromium. Both used 390×844 and 520×844. Project records were local QA fixtures, not live records. The final integrated build separately verified the native Search type selector after this broad route sweep. This is a route/state/control audit; it does not imply full-page pixel identity where records or production behavior differ.

| State | Prototype state | Candidate | 390 px | 520 px | Notes and limits |
| --- | --- | --- | --- | --- | --- |
| Sign In | `#login` | `/login` | 200 / no overflow | 200 / no overflow | Same split layout/brand phrase; executable login instead of simulation. |
| Registration | `#register` | `/register` | 200 / no overflow | 200 / no overflow | Production starts with email verification; reference starts name/password in a simulated flow. |
| Password request | `#forgot` | `/forgot-password` | 200 / no overflow | 200 / no overflow | Real email-request form; differing headline. |
| Password change | `#reset` | `/reset-password/{test-token}` | 200 / no overflow | 200 / no overflow | Real confirmation input and token gate; form only. |
| Challenge library | `#challenges` | `/daily-challenge` | 200 / no overflow | 200 / no overflow | Week, feature and library; real published calendar data and extra filters. |
| Challenge reader | `#challenge/c1` | `/scenarios/qa-mobile` | 200 / no overflow | 200 / no overflow | Situation, question, response gate, takeaway and wall; real access rules. |
| News list | `#news` | `/newsroom` | 200 / no overflow | 200 / no overflow | Lead/compact stories and filters; one seeded article so secondary brief not exercised. |
| News reader | `#article/n1` | `/newsroom/qa-mobile` | 200 / no overflow | 200 / no overflow | Reading progress, authored sections and related/discussion slots. |
| Community list | `#community` | `/community` | 200 / no overflow | 200 / no overflow | Guest editorial photo, composer invitation, filters, sidebar. |
| Conversation | `#post/p1` | `/posts/1` | 200 / no overflow | 200 / no overflow | Real public post, comment empty state and sidebar; authored content differs. |
| Public profile | `#profile/1` | `/members/2` | 200 / no overflow | 200 / no overflow | Public identity and tabs. |
| Search/results | `#search` | `/search?q=resume&type=career` | 200 / no overflow | 200 / no overflow | Actual Career tools result; candidate uses tabs instead of prototype select. |
| Search/empty | `#search` | `/search?q=totally-unmatched-zyyx` | 200 / no overflow | 200 / no overflow | Unmatched query renders the real empty state. |
| Terms | `#legal/terms` | `/terms` | 200 / no overflow | 200 / no overflow | Actual CMS terms and accessible policy navigation, not demo copy. |
| Privacy | `#legal/privacy` | `/privacy` | 200 / no overflow | 200 / no overflow | Actual CMS privacy and accessible policy navigation, not demo copy. |
| Refund | `#legal/refunds` | `/refund-policy` | 200 / no overflow | 200 / no overflow | Actual CMS refunds and accessible policy navigation, not demo copy. |
| Help | `#help` | `/help-center` | 200 / no overflow | 200 / no overflow | Actual help catalogue rather than sample content. |
| Challenge member | `#challenge/c1` | `/scenarios/qa-mobile` | 200 / no overflow | 200 / no overflow | Member response composer rendered; no submission or live AI. |
| Challenge archive | `#challenges` | `/daily-challenge?tab=saved` | 200 / no overflow | 200 / no overflow | Saved list with fixture record. |
| News saved | `#news` | `/newsroom?saved=1` | 200 / no overflow | 200 / no overflow | Saved list with fixture bookmark. |
| Community following | `#community` | `/community?tab=following` | 200 / no overflow | 200 / no overflow | Following selected, empty fixture state. |
| Conversation member | `#post/p1` | `/posts/1` | 200 / no overflow | 200 / no overflow | Member controls; no write or moderation action. |
| Profile owner | `#profile/0` | `/members/1` | 200 / no overflow | 200 / no overflow | Owner controls with seeded public profile. |
| Profile preview/guest | `#profile/0` | `/members/1?preview=guest` | 200 / no overflow | 200 / no overflow | Guest preview state for owner. |
| Profile setup | `#onboarding` | `/settings/profile/setup` | 200 / no overflow | 200 / no overflow | First optional setup step; not submitted. |
| Profile editor | `#edit/basic` | `/settings/profile?tab=edit` | 200 / no overflow | 200 / no overflow | Basic information editor; no write. |
| Profile privacy | `#edit/privacy` | `/settings/profile?tab=privacy` | 200 / no overflow | 200 / no overflow | Privacy editor; no write. |
| Account settings | `#settings` | `/settings/account` | 200 / no overflow | 200 / no overflow | Account tab and Notifications control; no write. |
| Notifications | `#notifications` | `/dashboard/features/notifications` | 200 / no overflow | 200 / no overflow | Initial fixture feed empty; All/Unread controls. |
| Growth overview | `#growth/overview` | `/dashboard?growth=overview` | 200 / no overflow | 200 / no overflow | Private overview and real suggestions. |
| Growth activity | `#growth/activity` | `/dashboard?growth=activity` | 200 / no overflow | 200 / no overflow | Private activity history and filters. |
| Growth progress | `#growth/progress` | `/dashboard?growth=progress` | 200 / no overflow | 200 / no overflow | Private progress with fixture records. |
| Growth saved | `#growth/saved` | `/dashboard?growth=saved` | 200 / no overflow | 200 / no overflow | Saved challenge, article and post from fixtures. |
| Growth milestones | `#growth/milestones` | `/dashboard?growth=milestones` | 200 / no overflow | 200 / no overflow | Private milestone rendering. |

## Additional verified navigation

- Isolated rendered signed-in mobile rail matched the reference pixel for pixel at 320, 360, 380, 390, 520, 768 and 800 px after excluding the prototype-only demo control shadow.
- Rail is hidden at 801, 1024 and 1440 px. More/Explore opens with the same icon order; mobile-width card columns, Enter/Escape, trigger focus return, normal and /home link generation, and simulated page-visibility gating passed.
- All loaded candidate headings use Space Grotesk. The prototype snapshot uses the original Space font downloads. The application uses the brand-configured Space Grotesk name with a Bangla-aware fallback.

## Not exercised by this route check

No actual email dispatch or verification-code consumption, AI provider calls, live notifications, paid operations, external support submissions, deployments, or admin changes were performed. Browser coverage complements application tests.


## Additional design surfaces

| Surface | Mobile verification | Production behavior preserved |
| --- | --- | --- |
| Guest home and More | 320 through 1440 px breakpoint/overflow checks; tab/icon order, modal width, keyboard and focus | Real destination links and existing visibility. |
| Course browse/detail, protected lesson, My Learning, saved/completed, notes and certificate | Phone, tablet and desktop routes; drawer, focus and print checked. Catalogue geometry compared at 320/390/768/1280. | Existing enrolled roles, content, notes and print/export. |
| Résumé and Interview | 390px/1240px; guided import, field conflicts, draft preview/download, dictation controls, retry and result layouts | Existing private app records and consent; no external provider or microphone check. |
| AI Overview and AI Usage | 390px/1280px; capability navigation, real-item selection, role gate, balances and refresh | No simulated scores or live provider calls; only published eligible items or honest empty state. |
| Membership/checkout/order/billing/support | 32 actual route/viewport comparisons at 320/390/768/1440. Support attachments and keyboard tested. | Authorized real plans/orders and verified forms. No merchant activation, payment, support send or forged status. |

### Final build recheck
All 34 core states above loaded in the final compiled app at both 390 and 520 pixels (68/68, zero runtime page errors or horizontal overflow). The public profile's six professional background cards were also checked at 320/390/1280, with the original privacy rules intact. Selected comparable mobile geometry was matched; genuine data and authentication differences remain listed above.


## How to read the numbers

- **68 core checks** = 34 route or state rows × 2 mobile widths. All responded 200 with no browser error or horizontal overflow in the scoped fixture.
- **10 guest navigation widths** = seven mobile widths plus 801, 1024 and 1440px, which exercise the hidden-rail breakpoint. Mobile labels, glyphs, rail height and More panel measurements matched the reference.
- **Focused comparisons** cover selected geometry and interactive states, not every possible data row, entitlement or layout. If the row mentions a production-only flow, it does not imply the simulation's behavior was copied.

## COR-01–COR-08 correction pass (2026-12-21)

| Finding | Affected page | Current result |
| --- | --- | --- |
| COR-01 | Home and public post cards | Reaction roster total now follows the Like control before Clap in the shared action row; browser behavior not verified. |
| COR-02 | Home courses | Existing published `coverUrl` path retained; live image rendering not verified. |
| COR-03 | Daily Challenge | Public Growth page rail now uses Home’s 1280px maximum and responsive gutters; existing `cover_image_path` and fallback retained; live visual check pending. |
| COR-04 | News & Insights | Public Growth page rail now uses Home’s 1280px maximum and responsive gutters; existing published article cover path retained; live visual check pending. |
| COR-05 | AI overview | Exact requested sentence removed from component. |
| COR-06 | AI overview | AI page now uses Home’s 1280px maximum and responsive gutters without an extra inset; hero and motif outlines removed. Live visual check pending. |
| COR-07 | AI overview | Resources disclosure removed from this page. |
| COR-08 | Community | Composer opener now uses an accessible Send icon; submit flow unchanged. |

### Community dashboard post-card correction (2026-12-21)

### Community card and offer-bar follow-up (2026-12-21)

| Area | Current result |
| --- | --- |
| Public and member Community cards | Format chips (including Experience and Poll) removed from both feed cards; authored tags remain. Public body and title now align with author text, and public poll controls regain the shared button styling. Guest voting still uses the join flow. Rendered comparison pending. |
| Offer bar | Offer background uses the existing primary theme token. Rendered comparison pending. |

The signed-in Community-style dashboard feed card suppresses the generic Experience chip and aligns post text with the author name on desktop. Other format labels and tags remain. Mobile keeps full-width post text. Rendered guest/member comparison is pending.
