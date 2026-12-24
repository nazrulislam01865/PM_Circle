# Business logic and approved Free-release rules

This document separates **release policy** (from the workbook Release Plan) from **observed code/config behavior** (from the archived project). If they disagree, record a gap; the release policy remains the acceptance basis until an authorized owner changes it.

## 1. Release policy from the supplied tracker

| Module | Free-release rule |
|---|---|
| Core, registration, profile, community | Free access to approved, tested non-AI features. |
| News and Insights | Public Newsroom live with controlled AI content generation; no public user generation. |
| Daily Challenge | One successful AI evaluation per authenticated user for each Asia/Dhaka calendar day. Failed jobs do not consume quota. Answers remain free. Past-challenge/archive evaluation eligibility requires confirmation. |
| Profile and Resume Builder | Profile is live. AI Resume Builder remains internal-only until plans/payment are approved. |
| AI Interview Preparation | Internal-only until plans/payment are approved. |
| Courses | Remove exactly three approved test courses. Publish only tested approved non-AI courses; otherwise show Coming Soon. |
| PMP Exam Simulator | Public access disabled. PMP work completes after other modules and payment/plan work. |
| Plans and payment | Everyone eligible gets Free membership. Prepare gateway and entitlements. No live checkout or charge. |
| Cleanup | Nazrul obtains Aminul approval of exact test IDs. Back up, restore-test, preserve genuine data. |
| P0 | Complete applicable Free-release security, cleanup, permissions, functionality and deployment checks before approval, or disable the affected feature. |
| P1 | Staging/next backlog; not a Free-launch blocker. |
| P2 | Future paid release; PMP last. |
| N/A approved | Only with Aminul approval and recorded evidence; never to bypass a real blocker. |

## 2. Identity, registration and Free membership

**Observed code:** `ActivateFreeMembership` locks the user row and advances onboarding to step 3; a code comment states that Free entitlement is intrinsic and no paid subscription is granted there. `CurrentMemberPlan` chooses an active paid subscription first, then a qualifying dated complimentary paid term if policy permits it, else Free.

**QA consequence:** a newly eligible member without paid/complimentary terms must resolve to Free. Registration, email verification, profile onboarding and first dashboard entry must not be conflated with admin access or a paid subscription. Verify the resolved plan and feature access on the server, not just the pricing page.

## 3. Membership feature matrix and module gates

**Observed code:** `ModuleAccess::published()` reads the published database policy row `membership_module_access.id=1`; when none is published, definitions/defaults come from `config/module-access.json`. `MemberFeatureAccess` maps Free/Plus/Pro ranks and applies feature-specific policy to course, interview, resume, exam and AI access.

**QA consequence:** file defaults are not proof of the current runtime plan matrix. Check the published policy in a safe admin/test context. Test each relevant operation using direct route/API calls. Keep hidden features hidden and server-denied.

## 4. Payment and purchase safety

**Release policy:** checkout and payment charges are off for the Free release.

**Observed config:** `config/payments.php` reads `PM_PAYMENTS_ENABLED`; `config/pmwaypoint.php` reads `PMC_PAYMENTS_ENABLED`; `config/pm-ai.php` separately controls AI purchases and refills. Multiple switches exist because membership payment and AI token purchase are distinct concerns.

**QA consequence:** identify every payment route and effective gate. Confirm no live checkout session, payment capture, provider request or charge can occur. Client-submitted amounts or claimed payment status must never be trusted; the service comments specify server-calculated membership amounts. Use fake/unconfigured or sandbox adapters only.

## 5. Community ownership, anonymity and media

**Observed code:** `PublishPost` creates the post through the authenticated user relation. Anonymous posts are initially `pending_review` and media is stored/delivered through protected paths; members-only content uses the local storage disk. Public non-anonymous content can use public storage. Domain actions manage reactions; queries determine per-viewer state and feed scopes.

**QA consequence:** Member A owns a post/comment/media object; Member B must be denied unauthorized read/update/delete actions. Test public, members-only and anonymous visibility separately. Test the direct media endpoint after logout. Confirm no synthetic/anonymous author details leak through feed payloads. The Free anonymous option is false in the unmodified file defaults, so check the published plan matrix before expecting Free access to it.

## 6. Profile privacy and resume handling

**Observed code:** `Profile` has field visibility preferences and hides the encrypted `private_resume_document` attribute. Resume export uses a private/no-store response with `nosniff` and frame-denial headers. AI resume requests record consent; workers recheck whether consent remains valid before processing.

**QA consequence:** distinguish public profile fields from private contact/resume fields, drafts, imports and exports. A second member must not fetch private CV data. AI actions require current consent and plan entitlement. Test with generated fixture content only.

## 7. Newsroom and retired Insights

**Observed code:** `config/insights.php` defaults `INSIGHTS_ENABLED` to false. `ApplicationPath` maps retired Insights links to Newsroom while disabled. Distinct Newsletter and Careers/Trends code roots are present.

**Release policy:** Newsroom is public; user-triggered public AI generation is not allowed. The release plan does not merge Newsletter and Trends/Insights stores.

**QA consequence:** verify public Newsroom behavior independently from admin Newsletter Studio and any retained Trends data. A redirect from `/insights` is expected when disabled; do not try to re-enable the retired module to satisfy old links.

## 8. Daily Challenge content and AI evaluation

**Observed code:** `Scenario` stores challenge lifecycle fields including `daily_slot`, `status`, publish/expiry times. `GrowthChallengeRead` derives dates with `Asia/Dhaka`. `ScenarioResponse` includes visibility and private assessment fields hidden from serialization. `AiFeatureCatalog` places `daily_challenge_review` on the Free minimum plan; `AiGateway` uses `daily_challenge_settings.max_reviews_per_user_daily` for this feature. Request admission locks the member row and checks idempotency and daily count before inserting the queued AI request. The count excludes `failed` and `cancelled` statuses, so in-flight work acts as a temporary reservation and terminal failure can release eligibility.

**Confirmed discrepancy:** the `2026_11_17_010000_add_daily_challenge_ai_settings.php` migration default is 10. `AiGateway.php` uses `created_at >= now('UTC')->startOfDay()` for the daily count, not an Asia/Dhaka start-of-day boundary. This is inconsistent with the release rule unless a later implementation/config change supersedes it. Validate this explicitly before pass.

**Open product decision:** `DC-039` asks whether past/archive challenges qualify. The release plan says confirm eligibility. Leave Blocked until Aminul records the decision.

## 9. AI Interview and AI Resume

**Observed code:** AI interview answer review is a separate AI feature; the feature catalog lists Plus as its minimum plan and the module access matrix contains interview options. AI resume features are also separately entitlement-checked, and consent is persisted/rechecked.

**Release policy:** these experiences remain internal-only until plans/payment approval. The P0 requirement is successful hiding plus successful direct-route/API denial for Free users, not feature completeness.

## 10. Courses and PMP

**Courses:** managed courses have separate catalog, lesson, enrollment/progress, practice attempt, review, resource and certificate workflows. Free course visibility/eligibility is policy-driven. Launch policy permits only tested approved non-AI courses; if none qualify, show Coming Soon. Exactly three approved test course IDs are to be removed/archived.

**PMP:** PMP has its own attempt and question-bank stack and membership gates. Launch policy says the simulator remains publicly disabled. P0 QA checks are negative authorization checks; P2 development is last.

## 11. Time and date semantics

`config/app.php` sets the Laravel timezone to UTC. Several domain operations explicitly use `Asia/Dhaka`, including Daily Challenge read/scheduling and editorial dates. Every business-day requirement must name its timezone and tests must use that timezone intentionally. A UTC calendar date is not interchangeable with a Dhaka calendar date.

## 12. Admin authority and approval

The workbook identifies Aminul as the final go/no-go decision owner. The task row has a single work owner (Nazrul or Pritha). Claude Code may report evidence and recommend a decision but must not approve cleanup, waive security checks, publish a plan matrix, activate payments, deploy or mark a release go.
