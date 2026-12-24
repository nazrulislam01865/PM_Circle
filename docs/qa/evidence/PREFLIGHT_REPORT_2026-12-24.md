# PMwaypoint QA — Stage 0 read-only preflight report

- **Date:** 2026-12-24 (Asia/Dhaka)
- **Executed by:** Claude Code (read-only)
- **Last updated:** 2026-12-24, after Module 01 discovery and its first automated run. Updates are marked *(Update)*; the original preflight findings are kept.
- **Scope:** Environment, isolation, catalogue validation, 13-module source/test map, release-policy discrepancies. No task ID was executed and no tracker status changed.
- **Repo:** `/Applications/XAMPP/xamppfiles/htdocs/laravel/PM_Circle`, branch `main`, HEAD `bbb44204a3a67d93543960fd8dce86f431c9536b` (2026-12-24 14:47 +0600, "Keep community author names and avatars visible when profiles are disabled").

> **Safety statement (preflight):** No application code, configuration, database record, tracker status or deployment was changed. No migration, seeder, Artisan, PHPUnit, build or provider call was run. Secret values were not printed (only "set/empty").
>
> *(Update)* After the preflight, focused PHPUnit suites were run for Module 01 using the safe-env wrapper (§9 step 1), and two test files were fixed with user authorization (BUG-002/003, uncommitted). Still no application code, config, data, tracker status, deployment or provider call was changed or made.

---

## 1. Summary — exit gate status

| Gate | Result |
|---|---|
| Git state recorded, uncommitted work preserved | ✅ |
| PHP ≥ 8.3 on default PATH | ✅ 8.4.24 (but an 8.1 binary is also on PATH — see E-02) |
| PHPUnit DB isolation (SQLite `:memory:`) | ✅ forced in `phpunit.xml` |
| PHPUnit external-service isolation | ❌ **Not isolated by default** — real e2a mail and AI keys load from `.env` (E-01). *(Update)* ✅ Mitigated per command: the §9 wrapper was verified (all provider keys empty, mailer `laravel`, AI off) and used for the Module 01 runs. Permanent fix still needs approval. |
| Non-PHPUnit Artisan target | ⚠️ Local PostgreSQL `pm_circle` (no config cache present today) |
| Catalogue: 462 IDs, no gaps/duplicates, counts match | ✅ |
| 13 module plans ↔ catalogue IDs and acceptance text | ✅ exact match |
| Module plan source/test references exist | ✅ all exist |
| Daily Challenge rule vs code | ❌ **Confirmed release-blocking discrepancy** (D-01) |
| *(Update)* Shell env vs `phpunit.xml` `force="true"` | ⚠️ Shell-exported variables win (E-05) — always use the pinned wrapper |

**Recommendation:** Do not run `php artisan test` / `composer test` / `composer ci:check` directly. Run PHPUnit only through the pinned wrapper in §9 step 1 until E-01 and E-05 are fixed permanently. *(Update)* Module 01 discovery and its first test run are done — see §9 and `M01_CLEANUP_DISCOVERY_2026-12-24.md`.

---

## 2. Git and workspace

`git status --short`:

```
 M README.md                          (QA pack README replaced the Insights pack README)
?? INSTALL_AND_RUN_COMMANDS.md
?? PMwaypoint_Insights_Reader_Prototype.html
?? "Pmway audit doc/"                 (Page-and-API-Inventory.xlsx, Live-Database-Export-Guide.docx)
?? START_HERE.md
?? con.jpeg
?? docs/qa/
```

- No stashes. All above preserved untouched.
- **G-01:** `CLAUDE.md` and `AGENTS.md` are **git-ignored** (`.gitignore:41-42`). The QA contract is not version-controlled; `docs/qa/` is untracked. RISK-007's mitigation ("retain old file in version control/history") is therefore not in effect. Decision for owner: commit `docs/qa/` and decide whether to un-ignore the instruction files.
- **G-02:** The source workbook `PMwaypoint_Module_Wise_Microtask_Tracker_V2.xlsx` is **not in the repository**. Catalogue validation below is against `docs/qa/07_FULL_TASK_CATALOG.md` only. Per README §4 the spreadsheet is the status source of truth — its location must be provided before any status update.
- **G-03:** RISK-008 — this checkout is local `main`; no staging/deployed build identifier is available. All observations below are source-level only.

## 3. Runtime versions

| Tool | Version | Note |
|---|---|---|
| `php` (default PATH) | 8.4.24 — `/opt/homebrew/opt/php@8.4/bin/php` | ✅ meets `^8.3` |
| `php` (also on PATH) | 8.1.17 — `/Applications/XAMPP/xamppfiles/bin/php` (listed 3×), plus php@8.3 | ⚠️ **E-02:** unsupported 8.1 binary is on PATH. Shells/IDEs/XAMPP scripts with different PATH order may pick it. Always invoke by absolute path or verify `php -v` first. |
| Composer | 2.9.7 (`#!/usr/bin/env php` → uses PATH php) | Inherits E-02 risk |
| Node | v22.24.0 | |
| npm | 10.9.9 | |
| Vite+ (`vp`) | v1.9.0 | |

Shell note: `head` in this user's shell resolves to a Perl LWP `HEAD` tool, not coreutils; use `/usr/bin/head` in scripts.

## 4. Test configuration and isolation

### 4.1 `phpunit.xml` (forced values)
`APP_ENV=testing`, `COMING_SOON_ENABLED=false`, `INSIGHTS_ENABLED=true`, `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:`, `DB_URL=""`, `APP_CONFIG_CACHE`/`APP_ROUTES_CACHE` → testing-specific paths, `PMC_SIGNUP_VERIFICATION_MODE=email`.
Non-forced: `CACHE_STORE=array`, `MAIL_MAILER=array`, `QUEUE_CONNECTION=sync`, `SESSION_DRIVER=array`, monitoring off. *(Update)* In practice **forced values can also be overridden** by a shell-exported variable — see E-05.

`tests/TestCase.php` only disables Inertia SSR. There is **no global `Http::preventStrayRequests()`**; only ~10 test files call it individually (184 test files total).

### 4.2 E-01 — PHPUnit can reach real external providers (BLOCKER for running tests)

`.env` is still loaded by Laravel under PHPUnit for every key not set in `phpunit.xml`. In this checkout `.env` has (values not printed):

| Key | State | Consumer |
|---|---|---|
| `PM_MAIL_PROVIDER` | set to `e2a` | `config/transactional-mail.php:5` |
| `E2A_API_KEY`, `E2A_SENDER_EMAIL` | set | `config/transactional-mail.php:8,10` |
| `OPENAI_API_KEY`, `GEMINI_API_KEY`, `OPENAI_POST_CHECK_API_KEY`, `OPENAI_RESUME_EXTRACT_API_KEY` | set | `config/pm-ai.php:12,25,31`, `config/pm-interview.php:9`, `config/pm-pmp.php:8` |
| `RECAPTCHA_SECRET_KEY`, `MAIL_PASSWORD` | set | `config/contact.php:15`, mail |
| `PM_AI_ENABLED` | true | `config/pm-ai.php:5` |

`app/Services/Email/EmailService.php:18-49` sends via `Http::withToken($key)` to `https://api.e2a.dev/v1/...` when the provider is `e2a`. `MAIL_MAILER=array` does **not** intercept this path. Only tests that explicitly set `transactional-mail.provider` (e.g. `tests/Feature/Auth/MemberEmailLoginTest.php:20`, `tests/Feature/Settings/AccountSettingsEnforcementTest.php:33`, `tests/Feature/PublicContactTest.php:24`) are safe. Any other test that triggers verification/activity/newsletter mail with `QUEUE_CONNECTION=sync` could make a real, authenticated provider call.

**This violates AGENTS.md §6 ("test run must not call a real AI provider") until mitigated.** No test was run in this preflight for that reason. Mitigation without touching config: §9 step 1 (verified and in use — see below).

### 4.3 Artisan outside PHPUnit
- `.env`: `APP_ENV=local`, `DB_CONNECTION=pgsql`, `DB_HOST=127.0.0.1`, `DB_DATABASE=pm_circle`, `QUEUE_CONNECTION=database`, `CACHE_STORE=redis` (see duplicates), `MAIL_MAILER=log`.
- `bootstrap/cache/` currently has **no `config.php`/`routes-*.php`** (only `packages.php`, `services.php`). So env overrides currently work — but a previous session (2026-12-19) wrote to real `pm_circle` because a config cache existed. Re-check before every Artisan command.
- **E-03:** `tests/Feature/Navigation/HomepageCacheBenchmarkTest.php:13-20` runs `migrate:fresh` on **PostgreSQL** when `PHASE3_POPULATED=1` (guarded by `scripts/phase3/guard.php`). Never export that variable in QA shells. *(Correction from Module 01 discovery: `scripts/phase3/` is absent, so the test would fatal at `require_once` before `migrate:fresh`; the rule stands.)*
- **E-05 *(Update)*:** A variable exported in the shell **overrides `phpunit.xml` values marked `force="true"`** in this setup. Observed in the Module 01 run: a wrapper `COMING_SOON_ENABLED=false` beat `phpunit.launch.xml`'s forced `true`, so the mounted-mode tests skipped until the wrapper stopped setting it. Consequence: a leftover `export DB_CONNECTION=pgsql` (or `DB_DATABASE=pm_circle`) in a developer shell would send PHPUnit to the real database. Mitigation: the §9 wrapper pins `DB_CONNECTION=sqlite DB_DATABASE=:memory: DB_URL=` explicitly. Permanent fix needs approval.
- **E-06 *(Update)*:** Tests using `Storage::fake` leave an untracked `storage/framework/testing/` folder. Remove it after each run (done for every Module 01 run).
- **E-04:** SQLite ignores `lockForUpdate()`. Concurrency tasks (DC-017, DC-027 and similar) cannot be proven under PHPUnit — they need PostgreSQL in an isolated staging/test DB.

### 4.4 `.env` hygiene (local only, informational)
Duplicate keys (last value wins in phpdotenv): `CACHE_STORE`, `OPENAI_POST_CHECK_API_KEY`, `PMC_COMPLIMENTARY_ACCESS_SUSPENDED`, `PMC_EMAIL_VERIFICATION_REQUIRED`, `PMC_SIGNUP_VERIFICATION_MODE` (×3), `PM_AI_PURCHASES_ENABLED`, `PM_AI_SUBSCRIPTION_GRANTS_ENABLED` (false→false→**true**), `REDIS_QUEUE_RETRY_AFTER`. Effective values are easy to misread; staging `.env` should be checked for the same issue.

## 5. Route mount and feature flags (local `.env` vs code defaults)

| Flag | Code default | Local `.env` | Release relevance |
|---|---|---|---|
| `COMING_SOON_ENABLED` → `launch.enabled` (`config/launch.php:5`) | `APP_ENV !== testing` | **true** | App mounted under **`/home`** locally (`app/Support/ApplicationPath.php:11-14`). PHPUnit forces false. |
| `INSIGHTS_ENABLED` (`config/insights.php:6`) | false | unset → false | `/insights` → `/newsroom` (`ApplicationPath.php:40`) |
| `NEWSLETTER_ENABLED` | false | true | |
| `PM_PAYMENTS_ENABLED` → `payments.enabled` | false | unset → false | Gate in `PaymentGatewayManager` |
| `PM_AI_PURCHASES_ENABLED` → `pm-ai.purchases_enabled` | false | false | Gate in `PaymentCheckoutService.php:26` |
| `PMC_PAYMENTS_ENABLED` → `pmwaypoint.payments_enabled` | false | unset | **Unused anywhere in `app/`, `routes/`, `resources/`** (dead flag — see D-04) |
| `PMC_SELF_SERVICE_COMPLIMENTARY_ACCESS_ENABLED` | false | **true** | Lets members self-select complimentary paid access (D-03) |
| `PMC_TEMPORARY_PAID_ACCESS_ENABLED` | **true** | unset | In `local`/`testing` env forces self-service complimentary on (`MembershipSettings.php:14-16`) |
| `PM_AI_SUBSCRIPTION_GRANTS_ENABLED` | false | true (last dup) | |
| `PMC_DEMO_CONTENT_ENABLED` | true | true | Demo content relevant to CLN cleanup tasks |
| `PM_MAIL_PROVIDER` | laravel | e2a | E-01 |

Stable machine routes outside the mount: `POST /webhooks/payments/{bkash|nagad|sslcommerz}` (`routes/web.php:15-18`), `GET /.well-known/passkey-endpoints` (`routes/web.php:20`).

## 6. Catalogue validation

Parsed `docs/qa/07_FULL_TASK_CATALOG.md`:

- **462 rows, 462 unique IDs, 0 duplicates, 0 numbering gaps**, every row has all 9 columns.
- Priority: P0 293 / P1 133 / P2 36. Phase: P0·1-Pre-release 277, P0·2-Deploy/monitor 16, P1·3 133, P2·4 11, P2·5 25. Owner: Nazrul 326, Pritha 136. Status: Open 462. Target date `2026-12-25` on 293 (all P0); blank on 169.
- Per-prefix counts match `00_PROJECT_ANALYSIS.md` §3 exactly: CLN 40, CORE 19, AUTH 19, SEC 46, PLAN 48, COM 33, PRO 43, NEWS 27, DC 39, INT 33, CRS 48, REL 40, PMP 27.
- Each module plan contains exactly its prefix's IDs, no foreign IDs, and **every acceptance check string appears verbatim** in its module plan.
- Caveat G-02: not compared against the original `.xlsx` (not present).

## 7. Module → source/test map

All source and test paths referenced in each module plan's "Code locations" / "Existing tests" sections exist in this checkout (one false miss was a bare filename `AiGateway.php`, which exists at `app/Domain/AI/Services/AiGateway.php`). Test files per area: AI 44, Admin 31, Community 17, Learning 14, Billing 11, Settings 10, Navigation 10, Account 8, Members 6, Auth 4, Exam 4, Launch 3, Trends 3, Interview 2, Rewards 2, Unit 7, Regression 1 (184 `*Test.php` files total). *(Update: `tests/Regression` actually holds 423 files — PHP checks and `.mjs` tests not named `*Test.php`.)* `routes/application.php` defines ~547 routes.

| # | Module (IDs) | P0/P1/P2 | Key source | Existing tests | Preflight observation |
|---|---|---|---|---|---|
| 01 | Cleanup & website (CLN-001–040) | 40/0/0 | routes/*, demo content config, course models | 3 referenced | Mostly backup/inventory/approval work on **real data** — needs staging + Aminul approval; cannot be done in PHPUnit. `PMC_DEMO_CONTENT_ENABLED=true` must be considered. `Pmway audit doc/PMwaypoint-Page-and-API-Inventory.xlsx` may seed CLN-001–004. |
| 02 | Core platform (CORE-001–019) | 13/6/0 | `ApplicationPath`, layouts, middleware | 5 | `/home` mount active locally. |
| 03 | Sign in/up (AUTH-001–019) | 19/0/0 | Fortify, `Auth/*` controllers, `ActivateFreeMembership` | 4 (Auth dir has only 4 files) | Highest E-01 exposure (verification emails). Thin auth test dir. |
| 04 | Security & AI (SEC-001–046) | 45/1/0 | `AiGateway`, `ExecuteAiRequest`, `AiExecutionRetry`, providers | 8 | Several items need staging infra (HTTPS/cookies/CORS/backups) — RISK-009. |
| 05 | Plans & payment (PLAN-001–048) | 17/20/11 | `ModuleAccess`, `MemberFeatureAccess`, `CurrentMemberPlan`, `PaymentCheckoutService`, `PaymentGatewayManager` | 7 | D-03, D-04. DB-published policy overrides file (RISK-004). |
| 06 | Community (COM-001–033) | 30/3/0 | `Domain/Community`, `PublishPost` | 7 | Anonymous posting Free=false in file defaults. |
| 07 | Profile & Resume (PRO-001–043) | 14/29/0 | `Profile`, resume export, `CvExtractionService` | 7 | `resume_ai` Free = none (file default) ✓; `PM_AI_RESUME_EXTRACT_ENABLED=true` locally — verify Free gating of extraction. |
| 08 | News & Insights (NEWS-001–027) | 27/0/0 | `Domain/Newsletter`, `Domain/Careers`, `ApplicationPath` | 6 | Insights off by default ✓. |
| 09 | Daily Challenge (DC-001–039) | 39/0/0 | `AiGateway`, `DailyChallengeSettings`, `GrowthChallengeRead`, `ScenarioController` | 7 | **D-01, D-02.** DC-039 Blocked (decision). |
| 10 | AI Interview (INT-001–033) | 3/30/0 | `Domain/Interview`, `InterviewAiReview` | 3 | `interview` Free = none ✓; D-03 could grant paid access. |
| 11 | Courses (CRS-001–048) | 4/44/0 | `Domain/Learning`, `LearningCourse*` | 6 | Three test course IDs not yet identified (CLN-013). `lesson_ai` Free=false ✓. |
| 12 | Release & deployment (REL-001–040) | 40/0/0 | deploy scripts, config | 4 | 16 phase-2 tasks remain Deferred until go/no-go. |
| 13 | PMP (PMP-001–027) | 2/0/25 | `PmpExamController`, `MemberFeatureAccess::allowsExamSimulator` | 6 | D-05. |

Detailed per-task implemented/partial/absent classification is the Stage-1 module discovery step and was not attempted here (runbook §2).

## 8. Discrepancies and release-blocking risks

### D-01 — Daily Challenge cap and day boundary (RISK-001) — **Confirmed, release-blocking**
- Release rule: 1 successful evaluation per user per **Asia/Dhaka** calendar day.
- `database/migrations/2026_11_17_010000_add_daily_challenge_ai_settings.php:18,24` — column default and seeded row value **10**.
- `app/Domain/AI/Services/AiGateway.php:183-192` — count uses `created_at >= now('UTC')->startOfDay()`. The UTC window resets at **06:00 Dhaka**, not 00:00. Consequences: (a) a member can be evaluated at 05:30 Dhaka and again at 06:30 Dhaka on the **same Dhaka date**; (b) a member evaluated at 23:00 Dhaka is still refused at 00:30 Dhaka the next date until 06:00. The boundary is wrong in both directions.
- Cap is admin-configurable 1–50 (`WorkspaceController.php:259-260`, `DailyChallengeController.php:39`), so **cap=1 is a config fix**; the **timezone is a code fix** and cannot be resolved by configuration.
- Consistent with policy: failed/cancelled excluded from the count (`:187`); admission serialized by `lockForUpdate` on the user row (`:152`); idempotent receipt on duplicate `client_key` (`:156-159`).
- **Coverage gap:** no test asserts `FEATURE_DAILY_LIMIT_REACHED` for Daily Challenge (code appears only in `app/` and frontend), and no test crosses Dhaka midnight for the cap.
- Expected outcome if executed today: DC-020/DC-031 **Fail** (code); DC-016/021/022/025/026/032 depend on the published DB value.

### D-02 — Daily Challenge concurrency proof needs PostgreSQL
DC-017/DC-027 require row-lock semantics; PHPUnit uses SQLite (E-04). Mark Blocked until an isolated PostgreSQL test target is approved.

### D-03 — Self-service complimentary paid access can bypass "Free only"
`app/Domain/Billing/Queries/MembershipSettings.php:14-16`: `signup`/`switching` default to on when `APP_ENV` is `local`/`testing` and `PMC_TEMPORARY_PAID_ACCESS_ENABLED` (default **true**), or when `PMC_SELF_SERVICE_COMPLIMENTARY_ACCESS_ENABLED` (local `.env`: **true**). `CurrentMemberPlan` honours eligible complimentary terms, which would unlock Plus/Pro-gated features (AI Interview, AI Resume, PMP). Release rule says everyone gets Free; AI Interview/Resume stay internal-only. Must verify staging/prod values (and any DB-stored `operational_settings`) before PLAN/INT/PRO/PMP gate tasks can pass.

### D-04 — Payment flags (RISK-003)
Effective checkout gates are `payments.enabled` (`PM_PAYMENTS_ENABLED`) in `PaymentGatewayManager` and `pm-ai.purchases_enabled` (`PM_AI_PURCHASES_ENABLED`) in `PaymentCheckoutService.php:26`. `PMC_PAYMENTS_ENABLED` / `pmwaypoint.payments_enabled` is **not referenced anywhere** — setting it to false gives false assurance. Free-plan defaults also enable `refill` and `wallet` (`config/module-access.json`); `/billing/ai-refill` exists (`routes/application.php:718`) and depends on `PM_AI_PAYMENT_FREE_REFILLS` (default false). Webhook endpoint is always mounted; "default rejects" per comment — verify.

### D-05 — PMP exposure
- Server-side: Free cannot start attempts — `allowsExamSimulator()` requires practice/mock option 1 or 2 (`MemberFeatureAccess.php:39-42`; enforced at `PmpExamController.php:34, 227`). File defaults give Free option 0 only ✓ (subject to DB-published policy).
- Exposure: `exam_browse` is **true for Free and guests** in file defaults, so `/exam-simulator/pmp`, `/exam-simulator/pmp/details`, `/simulators`, `/exams/pmp/enter`, `/exams/pmp/start-options` are reachable (`routes/application.php:367-376, 423-431`). Public navigation links "Exam Simulator" in `resources/js/layouts/pm/GrowthLayout.tsx:38` and the footer default (`config/pmp-public.php`, `explore_links`). PMP-001 ("Hide … from public navigation") is likely **Fail** unless the published policy turns `exam_browse` off.

### D-06 — Other observations to confirm in module discovery
- `PM_AI_ENABLED=true`, `PM_AI_EDITORIAL_ENABLED=true`, `PM_AI_RESUME_EXTRACT_ENABLED=true`, `PM_AI_POST_CHECK_ENABLED=true` locally — confirm staging values and that no public user-triggered generation exists (NEWS rule).
- Membership policy in DB (`membership_module_access` id 1) overrides all file defaults (RISK-004) — every entitlement conclusion above is file-default only.

### Unchanged register items
RISK-002 (DC-039 decision) Blocked; RISK-005/006 apply (mount `/home` active locally, UTC vs Dhaka); RISK-008/009 unverifiable without staging; RISK-010 Pending.

## 9. Recommended next steps

1. ✅ *(Done — verified 2026-12-24)* **Make test runs safe before any PHPUnit command** (no file changes needed). Use the pinned wrapper (also the reproduction command in `DEFECTS.md`):
   ```bash
   env APP_ENV=testing COMING_SOON_ENABLED=false DB_CONNECTION=sqlite DB_DATABASE=:memory: DB_URL= QUEUE_CONNECTION=sync MAIL_MAILER=array CACHE_STORE=array SESSION_DRIVER=array PM_MAIL_PROVIDER=laravel E2A_API_KEY= E2A_SENDER_EMAIL= OPENAI_API_KEY= GEMINI_API_KEY= OPENAI_POST_CHECK_API_KEY= OPENAI_RESUME_EXTRACT_API_KEY= RECAPTCHA_SECRET_KEY= MAIL_PASSWORD= TWILIO_AUTH_TOKEN= PM_AI_ENABLED=false PHASE3_POPULATED= /opt/homebrew/opt/php@8.4/bin/php vendor/bin/phpunit <TEST_FILE>
   ```
   Verified by bootstrapping config with this environment (no DB touched): `env=testing`, config not cached, `db=sqlite :memory:`, mail provider `laravel`, every e2a/OpenAI/Gemini/resume/interview/PMP/reCAPTCHA key empty, AI/payments/purchases off, queue `sync`, mailer `array`. For mounted-mode tests, drop `COMING_SOON_ENABLED=false` and add `-c phpunit.launch.xml` (E-05).
   Longer-term (needs approval, it's a config change): force these in `phpunit.xml` and add a global `Http::preventStrayRequests()` in `tests/TestCase.php`.
2. **Provide the workbook** `.xlsx` location (G-02) and decide on version-controlling `docs/qa/` and the instruction files (G-01).
3. **Record decisions needed from Aminul:** DC-039 archive eligibility; whether D-01 timezone fix is authorized; staging values for D-03/D-04 flags and published module-access policy.
4. **Identify an isolated staging target** (PostgreSQL, faked mail/AI/payment) with deploy commit ID — required for CLN backups/restore, concurrency (D-02), SEC infra checks and all direct-route checks under the `/home` mount.
5. ✅ *(Done)* **Stage-1 discovery for Module 01 (Cleanup & website)** — `M01_CLEANUP_DISCOVERY_2026-12-24.md`. First automated run: Launch 13/13 (mounted), course delete/catalog 10/10 after test fixes, community delete 14/16 (BUG-001). **Next:** Security → Auth → Core → Plans P0 → Community → Profile → News → Daily Challenge → Interview → Courses → PMP denial → Release prep.
6. *(Update)* Defect log started at `DEFECTS.md`: BUG-001 (private media `Cache-Control: public` — Open, owner to assign), BUG-002/003 (stale Learning tests — retest passed, uncommitted), plus 7 untriaged Learning baseline failures. Still to open, once the owner agrees: records for D-01 (Critical/High: AI cost and policy), E-01 (test-isolation), D-05 (PMP nav exposure), D-04 (dead flag) once the owner agrees they should be tracked as defects.

## 10. Task counts (current)

| Phase / Priority | Pass | Fail | Blocked | Deferred | N/A approved | Open |
|---|---:|---:|---:|---:|---:|---:|
| All 462 | 0 | 0 | 0 | 0 | 0 | 462 |

*(Update)* Still unchanged after Module 01: automated evidence was gathered for several CLN tasks, but none meets its acceptance yet, so no status moved.

No task was executed; statuses are unchanged from the uploaded snapshot.
