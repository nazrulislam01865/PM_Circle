# PMwaypoint Project Page Coverage Matrix

**Build:** PMwaypoint-Fully-Merged-Project.zip, 21 December 2026  
**SHA-256:** `aa8f8ead78749206a8517693699e1c0afb56419c859deadb308d759a263436d6`  
**Coverage:** Staging handoff. No production deployment. This is a screen and access matrix, not an export of all HTTP endpoints.

**Evidence key:** **Pixel** = screenshot comparison against the protected original or supplied prototype; **Browser** = recorded behavior or layout smoke check; **Feature** = focused application test; **Scope** = route/source inspection, not a tested end-to-end flow. Browser evidence is limited to the states and fixtures exercised; no record below implies full pixel parity unless marked **Pixel**.

## Public and entry screens

| Page or state | Route (normal mode unless noted) | Final treatment | Evidence and staging follow-up |
|---|---|---|---|
| Homepage | `/`; `/home` in launch mode | **Preserved** from main, including shared elements and signed-in redirect | **Pixel** at 390px and 1440px, cold load and after Newsroom navigation. **Feature** for redirect. |
| Coming Soon | `/coming-soon` in normal mode; `/` in launch mode | **Replaced** with standalone prototype. Admin-managed countdown. Own header/footer. | **Pixel + Browser + Feature**: animations, hover/links, saved-date changes, expiry and both mounts. Recheck approved date and route-mode configuration on staging. |
| Daily Challenge list | `/daily-challenge`, also `/scenarios` | **Redesigned**. Guest shell shared; existing visibility applied. | **Browser + Feature**. Check filters with populated staging data. |
| Daily Challenge detail | `/scenarios/{slug}` | **Redesigned**. Guest shell shared; access and visibility rules retained. | **Browser + Feature**. Verify private response visibility with a second account. |
| News & Insights feed | `/newsroom` | **Redesigned** combined Newsroom. Guest shell shared; real editorial data. | **Browser + Feature** for filters and listing. Check saved view with a member. |
| Newsroom reader | `/newsroom/{slug}`; legacy `/newsletter/{slug}` | **Redesigned**. Guest shell shared; retains revisions, charts, discussion and related reading. | **Browser + Feature**. Verify real covers and chart data; private/admin revisions must not be publicly visible. |
| Standalone Insights listing | `/insights` | **Body preserved**, guest shell shared. | **Scope** establishes no separate donor redesign; public layout covered by shared-shell smoke. |
| Standalone Insights reader | `/insights/{slug}` | **Body preserved**, guest shell shared. | **Scope**. Spot-check a staged report with comments and a cover. |
| Community feed | `/community` | **Redesigned**. Guest shell shared; signed-in composing governed by existing roles. | **Browser + Feature** for feed, filters and access. |
| Community post / discussion | `/posts/{post}` | **Redesigned**. Shared guest shell; underlying access and anonymity rules. | **Browser + Feature**. Verify anonymous display and notifications with two accounts. |
| Public member profile / unavailable state | `/members/{member}` | **Redesigned**. Published fields and Community content filtered by audience. | **Browser + Feature**. Check public, private and unavailable profiles. |
| Global search | `/search`; `/home/search` when launch-mounted | **Redesigned**, with published-content and permitted-profile filtering. | **Browser + Feature**. Verify search results remain correctly scoped for distinct users. |
| Membership and pricing | `/pricing?view=membership`, `/pricing`; signed-in `/membership` | **Redesigned** membership view. Plain pricing/checkout body retained. | **Browser + Feature** coverage for membership; no live payment tested. |
| Help Center | `/help-center` | **Redesigned** help presentation, existing support paths retained. | **Browser + Feature**. Check support handoff using staging mail if enabled. |
| Terms / Privacy | `/terms`, `/privacy` | **Redesigned** presentation with existing documents; guest shell shared. | **Browser / Scope** for page layout and routes. Review current legal content separately. |
| About / Contact | `/about`, `/contact` | **Shared shell only** for regular guests. Existing page content and behavior retained. | **Scope** for routes and shell. Contact delivery not tested live. |
| Course / simulator public pages | E.g. `/learning/courses/{course}`, `/simulators`, `/exam-simulator/pmp/details`, `/simulators/scrum` | **Shared shell only** where the regular guest layout applies. No change to course or live exam behavior. | **Scope** for route retention. Dedicated authenticated flows not rewrapped. |
| Sign-in / registration | `/login`, `/register`, registered `/join/step/*` pages | **Redesigned** auth presentation; dedicated auth layout, not public shell. | **Browser** on phone and desktop and both app mounts. Provider login not assumed. |
| OTP, password recovery and verification | Existing auth/recovery routes | **Redesigned** auth frame where applied; existing authentication rules. | **Browser / Feature** for supported test flows; external mail/OTP delivery not tested live. |

## Signed-in, admin and excluded screens

| Page or state | Route / entry point | Final treatment | Evidence and staging follow-up |
|---|---|---|---|
| Default member landing | `/dashboard` | **Preserved**. Not replaced with My Growth. | **Browser + Feature**; check role-based destinations. |
| My Growth | `/dashboard?growth=overview` and activity, progress, saved and milestones tabs | **Redesigned** private Growth workspace; separate from public profile and default dashboard. | **Browser + Feature** for authorized workspace data. Verify records do not cross accounts. |
| Notifications | `/dashboard/features/notifications` via bell → View all notifications | **Redesigned** member view. No bare `/notifications` page. | **Browser** on canonical route; **Feature** for anonymous-notification protection. |
| Member Challenge list and detail | `/dashboard/daily-challenge`, `/dashboard/daily-challenge/{slug}` | **Redesigned** member variants. Persisted draft and visibility controls. | **Browser + Feature**; verify resume and privacy with real staging roles. |
| Saved Community posts | `/saved-posts` | **Redesigned** protected list. | **Browser / Scope** for signed-in surface; verify saved state with staging records. |
| Profile settings and setup | `/settings/profile`, `/settings/profile/setup`, `/settings/profile/growth/{section}` | **Redesigned** editor and optional setup. | **Browser + Feature** for profile access and controls. |
| Account settings | `/settings/account` | **Redesigned** presentation. Password-confirmed email update retained. | **Browser + Feature**. Mail delivery not tested live. |
| Coming Soon settings | Admin → Coming Soon | Existing admin page **retained**; saved date feeds the new standalone page. | **Feature** for saving the date and reading it publicly. |
| Newsroom editorial review | Admin → Newsletter/Newsroom review | **Targeted update** to editorial type/geography; no blanket admin redesign. | **Feature / Scope**. Stage a reviewer draft-to-publish flow using test content. |
| Other admin / protected tools / live exams | Existing role-protected routes; e.g. `/interview-preparation` | **Preserved**, not put in the regular guest shell. | **Scope / Browser** for shell isolation and login redirection; full tool and assessment flows not audited here. |
| Error, unavailable and special recovery layouts | Existing status and recovery routes | **Preserved** where a dedicated layout applies. | **Scope**; verify representative states before production sign-off. |
| What's New | No separate donor route | **Not applicable**. Relevant current-content designs live in Newsroom and Growth. | **Scope**. Do not count as a missing port. |

**Route notes:** `/home` is the ordinary app mount when launch mode is enabled. The canonical paths above are shown without that prefix except where explicitly illustrated. Integrated route comparison was unchanged against the prior design merge: 607 entries in normal mode and 608 in launch mode. Where a collected test covers a feature family, it does not imply every alias or role permutation was exercised.

**Evidence:** `docs/PMwaypoint-Fully-Merged-QA.md`, `docs/PMwaypoint-Coming-Soon-QA.md`, and `docs/PMwaypoint-Design-Merge-QA.md`. This file updates the historical Batch 1 matrix; the canonical Notifications route supersedes a stale path in the earlier design-merge notes.

### Targeted corrections · December 21, 2026

| Surface | Findings | Verification |
| --- | --- | --- |
| Four public pages and shared navigation | 1–2 · Hover decoration, project branding and role removal | Guest Chrome and custom-brand render check. Local logo uses bundled fallback. |
| Home | 3–4, 6–7 · Article covers, published courses, simulator and closing CTA | CTA aligned at three widths. Missing cover files use project artwork. Enabled course and simulator paths verified in isolated renders only. |
| Home and Community post cards | 5 · Shared action order and reaction menu | Single-row menu and guest join prompt checked. |
| Daily Challenge and both readers | 8–9 · Horizontal menu and standard reader width | Chrome at 1680, 390 and 320 px. |

See [correction QA](../PMwaypoint-Fully-Merged-QA.md#targeted-corrections) for test limitations.

**Home Courses follow-up (supersedes finding 4 above)** — Verified three published database previews with stored thumbnails on Home at 1680, 390 and 320 px. The Home section switch controls preview visibility. Catalogue links and enrollment remain subject to module restrictions.

**Home course card styling follow-up** — The latest reference supersedes the photo thumbnails. Home uses the gradient artwork and real published metadata. Restricted visitors can browse featured previews without opening protected routes.

**Home course links** — Courses enabled locally for guests and members. Browse all courses opens /learning. Start free course and Preview course open the corresponding /learning/courses/{slug} pages. Removed the preview dialogs.

**Daily Challenge public grid** — Reference card proportions, full-width status, associated cover above placeholder, and viewer-only completion and scoring. Verified at 1440, 768, 390 and 320 px. Live image verification is limited by missing source files.
