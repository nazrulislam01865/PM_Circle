# PMwaypoint project analysis for QA

## 1. Inputs analyzed

- `Archive.zip` — archived PMwaypoint application and its existing project instructions/tests.
- `PMwaypoint_Module_Wise_Microtask_Tracker_V2.xlsx` — Dashboard, Task Tracker and Release Plan tabs.
- `Pasted markdown.md` — security/AI checklist SEC-001 through SEC-046, matching the security section in the workbook.

The application archive was inspected without using or exposing `.env` secrets. The QA pack reflects code and configuration files present in the archive; it does not claim that the archived code is the deployed version.

## 2. Project snapshot

| Area | Observed value |
|---|---|
| Backend | Laravel 13 (`laravel/framework` `^13.17`) |
| Runtime requirement | PHP `^8.3` |
| Frontend | Inertia Laravel v3, React 19, TypeScript, Tailwind v4 |
| Frontend tooling | Vite+ (`vp`); scripts exposed through npm |
| Backend structure | Controllers under `app/Http/Controllers`, domain logic under `app/Domain`, models under `app/Models` |
| Route entry | `routes/web.php`, `routes/application.php`, `routes/launch.php` |
| Test runner | PHPUnit 12.5 range, configured in `phpunit.xml` |
| Default app timezone | UTC (`config/app.php`) |
| Dhaka-specific logic | Several challenge, editorial and other flows explicitly use `Asia/Dhaka` |

## 3. Tracker analysis

The workbook has 3 tabs: `Dashboard`, `Task Tracker`, and `Release Plan`.

| Module | Tasks | P0 | P1 | P2 | Owner |
|---|---:|---:|---:|---:|---|
| Cleanup and website | 40 | 40 | 0 | 0 | Nazrul |
| Core platform | 19 | 13 | 6 | 0 | Nazrul |
| Sign in and sign up | 19 | 19 | 0 | 0 | Nazrul |
| Security and AI controls | 46 | 45 | 1 | 0 | Nazrul |
| Plans and payment | 48 | 17 | 20 | 11 | Nazrul |
| Community | 33 | 30 | 3 | 0 | Pritha |
| Profile and Resume Builder | 43 | 14 | 29 | 0 | Pritha |
| News and Insights | 27 | 27 | 0 | 0 | Pritha |
| Daily Challenge | 39 | 39 | 0 | 0 | Nazrul |
| AI Interview Preparation | 33 | 3 | 30 | 0 | Pritha |
| Courses | 48 | 4 | 44 | 0 | Nazrul |
| Release and deployment | 40 | 40 | 0 | 0 | Nazrul |
| PMP Exam Simulator | 27 | 2 | 0 | 25 | Nazrul |


Totals: **462 tasks**; P0 **293**, P1 **133**, P2 **36**. Owner totals: Nazrul 326, Pritha 136. Uploaded status snapshot: Open 462. The dashboard records zero Pass and a pending final decision.

Phase distribution:

- **1. Pre-release:** 277
- **3. Staging / next:** 133
- **4. Paid release:** 11
- **2. Deploy / monitor:** 16
- **5. PMP last:** 25


The dashboard/release rules split P0 as 277 phase-1 pre-release checks and 16 phase-2 deploy/monitor checks. P1 belongs to staging/next. P2 belongs to paid-release and PMP-last work. Target dates in the workbook are target checks, not proof of completion or release authorization.

## 4. Architecture map

### Request and route composition

- `routes/web.php` loads launch routes and mounts `routes/application.php` under the path prefix determined by `ApplicationPath::prefix()`.
- `routes/launch.php` isolates the Coming Soon page and subscription capture from the usual member application middleware.
- `app/Support/ApplicationPath.php` canonicalizes logical application URLs and maps retired Insights URLs to Newsroom when Insights is disabled.
- Stable provider webhooks and `.well-known/passkey-endpoints` are kept outside the app prefix.
- When `COMING_SOON_ENABLED` is true, the app is mounted beneath `/home`. Tests set this false; verify the active setting before browser/path checks.

### Backend domain boundaries

- Identity/Profile: `app/Domain/Identity`, `app/Http/Controllers/Settings`, `app/Models/Profile.php`, `app/Models/User.php`.
- Billing/plans: `app/Domain/Billing`, `config/module-access.json`, `config/payments.php`, `config/pmwaypoint.php`.
- AI: `app/Domain/AI`, `config/pm-ai.php`, `app/Domain/AI/Jobs/ExecuteAiRequest.php`.
- Community: `app/Domain/Community`, `app/Http/Controllers/Community`, `app/Models/Post.php`, `Comment.php`, `PostReaction.php`.
- Daily Challenge: `app/Domain/DailyChallenge`, `app/Http/Controllers/Scenario`, admin Daily Challenge controllers and `Scenario`/`ScenarioResponse` models.
- Learning: `app/Domain/Learning`, `app/Http/Controllers/Learning`, `app/Http/Controllers/Admin/LearningCourse*`, `LearningCourse` model family.
- Interview: `app/Domain/Interview`, `app/Http/Controllers/Interview`, `InterviewAiReview` and related AI gateway feature.
- Career trends/Newsroom: `app/Domain/Careers`, `app/Domain/Newsletter`, `app/Http/Controllers/PublicSite/NewsletterController.php` and newsroom interaction controller.
- PMP: `app/Http/Controllers/Exam`, `app/Services/Exam/PmpQuestionPool.php`, AI PMP token quota and PMP support content.

### Frontend

- Inertia resolver: `resources/js/app.tsx`.
- Pages: `resources/js/pages/`.
- Feature components: `resources/js/components/`.
- Shared public/member layouts: `resources/js/layouts/pm/`.
- Generated route/actions/Wayfinder code should be regenerated, not hand-edited.

## 5. Verified business logic observations

1. **Free membership baseline:** `ActivateFreeMembership::execute()` advances onboarding and explicitly does not create a paid subscription. `CurrentMemberPlan` resolves active paid plans or eligible dated complimentary terms; without either, it resolves to Free.
2. **Plan entitlements:** `ModuleAccess` reads the published `membership_module_access` policy if present; otherwise it uses `config/module-access.json` defaults. The release runtime must be checked because DB-published policy can differ from file defaults.
3. **Payment safety:** payment-related environment toggles are represented in `config/payments.php` and `config/pmwaypoint.php`. The release plan is stricter: no live checkout or charge. Verify actual effective flags and gateway adapter in staging; do not use production payment methods.
4. **AI request lifecycle:** `AiGateway` validates feature entitlement and subject context, rate-limits admissions, creates a durable request in a transaction, stores encrypted payload and budget snapshot, and dispatches `ExecuteAiRequest` after commit. Execution rechecks user/plan/context/consent. `ExecuteAiRequest` uses one queue try; `AiExecutionRetry` implements bounded deferral for eligible transient provider failures.
5. **Daily Challenge privacy:** `ScenarioResponse` hides AI assessment fields from ordinary serialization. Public-wall scope excludes private answers; member sharing logic is tied to scenario participation and explicit visibility.
6. **Profile/resume privacy:** `Profile` hides `private_resume_document` and stores it as an encrypted array. Resume exports are returned with `private, no-store`, `nosniff` and frame-denial headers.
7. **Community media/ownership:** `PublishPost` records the signed-in owner. Anonymous posts use a pending-review status and protected media path; members-only media is stored on the local disk. Actions and queries are domain-separated; authorization must still be tested end to end.
8. **Newsroom/Insights separation:** `INSIGHTS_ENABLED` defaults false in the archived config. `ApplicationPath` routes retired Insights links toward Newsroom when disabled. Newsletter and Trends/Insights systems are separate and must remain separate.
9. **Route mount:** the app may be under `/home` in launch mode. Do not use literal root paths as the sole verification of the app.
10. **Timezone:** global Laravel timezone is UTC; domain logic often explicitly uses `Asia/Dhaka`. Do not infer that any UTC-day database query is a Dhaka-day query.

## 6. Existing test assets

The archive already has a significant PHPUnit and regression test base. Important suites are referenced in each module plan. Examples include:

- Auth: `tests/Feature/Auth/*`
- Community: `tests/Feature/Community/*`
- Profile: `tests/Feature/Settings/*`, `tests/Feature/Members/*`
- Billing: `tests/Feature/Billing/*`
- AI: `tests/Feature/AI/*`
- Daily Challenge: `tests/Feature/AI/DailyChallenge*Test.php`, `tests/Feature/Admin/DailyChallenge*Test.php`
- Interview: `tests/Feature/Interview/*`, `tests/Feature/AI/InterviewAiReviewTest.php`
- Learning: `tests/Feature/Learning/*`
- PMP: `tests/Feature/Exam/*`
- Launch: `tests/Feature/Launch/*`

Read relevant tests before adding duplicates. Existing tests demonstrate intended fixtures and fakes; they do not by themselves prove staging or production configuration is correct.

## 7. Audit limitations

- The archive is not proof of the deployed revision. Record branch/commit/deploy identifier before comparing staging.
- Runtime `.env`, cached config values, production DB policy rows, actual payment gateway setup, provider availability, WAF/CORS/CDN rules, storage ACLs, backup controls and logging retention were not established by reading the safe source snapshot. They must be checked in the authorized environment without exposing secret values.
- No destructive cleanup, deployment, live payment, real provider call or production smoke action was performed for this document pack.
- The workbook has task rows and acceptance statements, but some business decisions are explicitly unresolved (e.g. archive Daily Challenge evaluation eligibility). Keep those items blocked until approved.
