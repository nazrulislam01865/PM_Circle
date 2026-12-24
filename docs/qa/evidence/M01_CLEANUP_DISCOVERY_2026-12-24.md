# Module 01 — Cleanup and website: discovery and automated QA

- **Date:** 2026-12-24 (Asia/Dhaka) · **Commit:** `bbb44204` (`main`) · **Executed by:** Claude Code
- **Scope:** CLN-001 – CLN-040 (all P0 / 1. Pre-release / owner Nazrul)
- **Method:** Stage 1 (§1–7): static reading of routes, controllers, models, migrations, seeders, config and frontend, plus the two files in `Pmway audit doc/`. Stage 2 (§8): focused PHPUnit runs under the safe-env wrapper (in-memory SQLite, every real provider credential blanked). No Artisan command outside PHPUnit, database query, browser or provider call was run.
- **Last updated:** 2026-12-24 — includes Stage-2 results, defects BUG-001–003 (`DEFECTS.md`) and the retest after the user-authorized test-only fixes for BUG-002/003.
- **Changes to the repo:** only the two test files fixed for BUG-002/003 (4 lines, uncommitted). No application code, config, data or tracker status changed.

> Classification key — **Implemented**: code/tooling exists that should satisfy the acceptance (still needs evidence). **Partial**: exists but has a gap against the acceptance. **Absent**: no code/tooling in repo. **Ops/Data**: cannot be decided from source; needs server/staging data. **Decision**: acceptance needs an owner ruling first. Nothing here is a Pass.

## 1. Summary

| Group | Tasks | Classification | Automated evidence (2026-12-24) | Blocked on |
|---|---|---|---|---|
| Inventory | CLN-001–004 | Implemented (candidate evidence exists) | Launch suite 13/13 in mounted mode (supports, doesn't replace a `route:list` diff) | Safe Artisan run + reviewer sign-off |
| Backup / restore | CLN-005–007 | **Absent** (no tooling in repo) — Ops | Not testable in PHPUnit | Server access, staging DB |
| Dummy-data identification | CLN-008–012 | Ops/Data (export guide exists) | Not testable in PHPUnit | Nazrul running the read-only export on production |
| Course identification / export | CLN-013–015 | Ops/Data (export guide covers all 16 dependent tables) | Not testable in PHPUnit | Three course IDs from Aminul |
| Approval | CLN-016 | Process | — | Aminul |
| Community/account removal | CLN-017–021 | **Absent** tooling; cascades are dangerous | In-app soft delete green (`MemberContentDeletionTest`, `CommunityReportWorkflowTest`); no test of hard-delete cascades | Approved script + approval |
| Course archive/delete | CLN-022–024 | Implemented (admin soft delete) | **Green after BUG-002 fix** — soft delete, unpublish, enrollment kept, audit, direct URL 404 | Course IDs, approval |
| Orphan check | CLN-025 | **Decision** | Not run | Archive vs hard-delete ruling |
| Reconciliation / genuine data | CLN-026–028 | Ops/Data | Not testable in PHPUnit | Cleanup run in staging |
| Website content | CLN-029–035 | Mixed; **likely Fail** on 032, 034, 035 | Not run (needs runtime content / browser) | Runtime DB content |
| Caches / sitemap | CLN-036–037 | 036 Implemented; **037 Absent** | `HomepageCacheTest` not yet run | Decision on sitemap |
| Post-cleanup verification | CLN-038–040 | Partial (040 file gap) | 038 green after BUG-002/003 fixes; 039 green; 040 has **BUG-001** (private media headers) | Cleanup run |

**New defects/gaps found:** M01-G1 (cascade deletes take genuine content), M01-G2 (post images survive deletion and stay public), M01-G3 (no sitemap), M01-G4 (placeholder testimonials / generic social links / unverified "3,000+" claim on the public PMP page), M01-G5 (unfinished simulator previews advertised publicly), M01-G6 (no backup tooling). See §4.

**Defects opened:** BUG-001 (private media served with `Cache-Control: public` — app, Medium, Open), BUG-002 and BUG-003 (stale Learning tests — fixed in tests, retest passed, uncommitted). Plus 7 untriaged baseline failures elsewhere in `tests/Feature/Learning`. See `DEFECTS.md` and §8.

## 2. Key facts discovered

**Inventory workbook.** `Pmway audit doc/PMwaypoint-Page-and-API-Inventory.xlsx` (modified 2026-12-24 12:14, after the last `routes/` commit on 2026-12-22) has four sheets named for the tasks: CLN-001 Public Pages (72 rows), CLN-002 Signed-in Screens (198), CLN-003 Admin Screens (375), CLN-004 APIs (453; 436 unique names; types Admin 229, Member 155, integration 39, protected 23, Guest 7). A static cross-check against every `->name('…')` in `routes/*.php` found only 30 workbook names with no source fragment, all Fortify package routes (`password.*`, `two-factor.*`, `passkey.*`, `logout`) — expected. The 153 route fragments absent from the API sheet are GET pages, which belong in sheets 1–3. The workbook looks generated from the route table and current, but **an authoritative diff needs `php artisan route:list --json`** in an environment confirmed safe (it boots the app against the local PostgreSQL config; no config cache exists today).

**Export guide.** `Pmway audit doc/PMwaypoint-Live-Database-Export-Guide.docx` (CLN-008–015) uses `PGOPTIONS=default_transaction_read_only=on`, a private `umask 077` folder, and `\copy` exports for users, posts, comments, post/comment reactions, attachments, courses, enrollments and every learner-progress table. The course dependency list was checked against the migrations: **all 16 tables with `course_id`/`course_slug` are covered** (certificates, completions, lesson_progress, practice_attempts, questions, recommendations, resources, reviews, demo enrollments, demo saves, lesson annotations/checks/comments/cues/recommendations/reviews), and it also lists `information_schema` columns as a safety net.
- Caution: users are labelled by `CASE WHEN is_admin → 'Protect admin' WHEN email LIKE 'demo-%@example.invalid' → 'Seeded demo candidate' ELSE 'Review manually'`. The module plan forbids inferring test records from email domains. The label is fine as a *candidate* hint only; Aminul's approval must be per exact ID.

**Where dummy data comes from.** `database/seeders/DatabaseSeeder.php:12-14` runs demo seeders (`LearningDemoSeeder`, `DemoScenarioSeeder`, `DemoProfileAndDiscussionsSeeder`, `DemoHomePageSeeder`, `PmpExamQuestionSeeder`) **only in `local`/`testing`**. All demo user emails are `demo-*@example.invalid`. Code-rendered demo content (`pmwaypoint.demo_content_enabled`) is also limited to `local`/`testing` (`PostController.php:226,234`, `HomeController.php:41`, `DashboardOverview.php:21`). So any dummy data in production came from manual testing or the `SeedLearningPreview` / `SeedLessonWorkspacePreview` Artisan commands — not from the default seeder.

**Delete behaviour (critical for CLN-017–025).**
- `Post` and `Comment` use `SoftDeletes`. The member/admin delete endpoint (`DELETE /posts/{post}`, `PostManagementController::destroy` → `ActivityAudit::deleteContent`) soft-deletes and writes an audit event. **No `forceDelete()` exists anywhere in `app/`.** There is **no admin route to delete a user account.**
- Hard SQL deletes cascade widely:
  - `users` → `posts.author_id` and `comments.author_id` are `cascadeOnDelete`; ~65 other `user_id` FKs cascade; 2 `user_id` FKs in billing/AI-credit tables are `restrictOnDelete` (user deletion fails if such rows exist).
  - `posts` → `comments`, `post_reactions`, `post_reaction_counts`, `post_saves`, `post_reports`, `post_hides`, `post_poll_options/votes`, `post_check_runs/violations`, `post_engagement_stats` all cascade. **Hard-deleting one dummy post hard-deletes genuine members' comments and reactions on it.**
  - `comments.parent_id` is `nullOnDelete` (replies survive, detached).
- `ActivityAudit::deleteContent` does not delete stored files. Public, non-anonymous post images live on the `public` disk (`storage/app/public`, `config/filesystems.php:41-45`), which is served directly at `/storage/...`.

**Course delete behaviour.** `Admin\LearningCourseController::destroy` (`app/Http/Controllers/Admin/LearningCourseController.php:321-337`) requires `is_admin` and a typed `DELETE` confirmation. It locks the row, unpublishes, **soft-deletes** (`LearningCourse` uses `SoftDeletes`) and writes `activity_audit_events` `course_deleted`; the flash message says "Learner records have been retained". Public lookups use Eloquent with `where('is_published', true)` (`CourseLearningController.php:195`, `CourseReviewController.php:17`), so soft-deleted courses are excluded from catalog and slug URLs. FKs: 10 course tables `cascadeOnDelete`; `learning_course_questions` and `learning_course_resources` have **no cascade**, so a hard delete fails while they exist.

**Homepage/cache/content.**
- Homepage figures are live counts (`HomeController.php:62-64`: published challenges, newsletter issues, public discussions) — not hard-coded.
- No "lorem ipsum" in `resources/js` or `config` (scanner hits were false positives in `useExploreMenu`).
- All 10 static `/images/...` references in config/seeders exist under `public/`.
- Public homepage cache (`app/Support/Home/PublicHomepageCache.php`) is generation-based. `homepage_cache_generations` is bumped by **database triggers** (defined in its migration), so even direct SQL cleanup invalidates it. Disabled by default (`PMC_HOMEPAGE_CACHE_ENABLED=false`).
- **No sitemap**: no route, controller, package or `public/sitemap*.xml`. `public/robots.txt` is `User-agent: * / Disallow:` (everything crawlable).
- Public PMP page defaults (`config/pmp-public.php`, rendered by `resources/js/pages/exam/Public.tsx`) contain three placeholder testimonials ("Learner name", "Add an approved learner quote…"), "Illustrative prices", a hero claim "3,000+ scenario-based questions", generic social URLs `https://www.linkedin.com/` etc. (`:137-138`), and footer payment badges (Stripe, SSLCOMMERZ, bKash, Nagad) while checkout is off. Admin overrides stored in the DB may replace these.
- Public navigation: "Exam Simulator" → `/simulators` in `resources/js/layouts/pm/GrowthLayout.tsx:38`; footer explore link `/exam-simulator/pmp`. Public preview pages `/simulators/project`, `/simulators/business-analysis`, `/simulators/capm`, `/simulators/pmi-acp` (`routes/application.php:376-382`) have **no module-access middleware**.

## 3. Task-by-task map

| ID | Acceptance (verbatim) | Source / tooling | Existing test | Classification & note |
|---|---|---|---|---|
| CLN-001 | Each public URL is recorded | Inventory xlsx sheet 1 (72); `routes/web.php`, `routes/launch.php`, `routes/application.php`, `ApplicationPath` | `tests/Feature/Launch/LaunchRoutingTest.php` — 4/4 green in mounted mode | Implemented (candidate). Confirm `/home` mount column and diff against `route:list`. |
| CLN-002 | Each member screen is recorded | xlsx sheet 2 (198) | — | Implemented (candidate). Same. |
| CLN-003 | Each admin route is recorded | xlsx sheet 3 (375) | — | Implemented (candidate). Same. |
| CLN-004 | Every exposed endpoint is classified | xlsx sheet 4 (453, 5 types) | — | Implemented (candidate). Fortify routes are present; webhook and `.well-known` included. |
| CLN-005 | Backup file is stored securely | None in repo (no backup package or `pg_dump` script) | — | **Absent** / Ops (M01-G6). |
| CLN-006 | Storage snapshot is available | Disks `local` (`storage/app/private`), `public` (`storage/app/public`); `s3` configured but unused locally | — | **Absent** / Ops. Both directories must be captured. |
| CLN-007 | Restored records match the backup | — | — | Ops. Needs an isolated PostgreSQL staging target. |
| CLN-008 | Test accounts are separated from real users | Export guide §2 (users CSV with candidate label) | — | Ops/Data. Label is a hint only. |
| CLN-009 | Real posts are excluded | Export guide §2 (posts CSV) | — | Ops/Data. |
| CLN-010 | Real comments are excluded | Export guide §2 | — | Ops/Data. |
| CLN-011 | Real reactions are excluded | Export guide §2 (post + comment reactions) | — | Ops/Data. |
| CLN-012 | Real attachments are excluded | Export guide §2 (post-image, comment media) | — | Ops/Data. |
| CLN-013 | Exactly three target courses are documented | Export guide §3 courses CSV | — | Ops/Data — awaiting IDs. |
| CLN-014 | Lessons, questions and dependent records are included | Export guide §6: all 16 dependent tables (verified complete against migrations) | — | Implemented (procedure). |
| CLN-015 | Genuine learner progress is protected | Export guide §3 enrollments/progress/attempts/completions/certificates | — | Ops/Data. |
| CLN-016 | Aminul approves exact record IDs before cleanup | — | — | Process. Approval pack must show cascade impact (M01-G1). |
| CLN-017 | Only approved comment IDs are affected | Soft delete via `DELETE /posts/{post}/comments/{comment}` (owner/admin, one at a time); no bulk tool | — | **Absent** (bulk). Comment hard delete cascades to its reactions; replies detach (`nullOnDelete`). |
| CLN-018 | Only approved reaction IDs are affected | Only owner "unreact" endpoints | — | **Absent** (admin/bulk). |
| CLN-019 | Only approved post IDs are affected | Soft delete via `PostManagementController::destroy` | `MemberContentDeletionTest`, `CommunityReportWorkflowTest` — green | **Partial**. Hard delete would also remove genuine comments/reactions/saves/reports (M01-G1). |
| CLN-020 | No genuine attachment is removed | No file removal on delete | — | **Partial** (M01-G2). Files need a separate, ID-listed removal step. |
| CLN-021 | No genuine account is removed | No admin account-delete route; hard delete cascades to ~67 tables, blocked by 2 restrict FKs | — | **Absent**, high risk (M01-G1). Prefer deactivation over deletion — decision. |
| CLN-022 | Approved first course is absent from catalog | `LearningCourseController::destroy` (soft delete + audit); published-only lookups | `CourseLibraryDeletionAndDeferredAccessTest` — green after BUG-002 fix | Implemented; automated evidence exists. |
| CLN-023 | Approved second course is absent from catalog | same | same | Implemented; automated evidence exists. |
| CLN-024 | Approved third course is absent from catalog | same | same | Implemented; automated evidence exists. |
| CLN-025 | No orphan lesson, question or result remains | Soft delete keeps every dependent row; hard delete blocked by questions/resources FKs | — | **Decision**: does "archive" satisfy "no orphan"? |
| CLN-026 | Before and after counts match approvals | Export guide CSVs as the "before" | — | Ops/Data. |
| CLN-027 | Sample genuine accounts still work | — | Auth tests (not equivalent) | Ops/Data (staging). |
| CLN-028 | Real content and learner progress persist | — | — | Ops/Data. |
| CLN-029 | Only approved banners remain | Admin-editable content (`PublicPageContent`, `HomepagePresentation`, `config/homepage-*.php`, `config/pmp-public.php`) | — | Ops/Data: DB overrides decide. |
| CLN-030 | No lorem ipsum or test copy remains | Source clean of lorem; `config/pmp-public.php` has placeholder testimonial copy | — | **Partial** — likely Fail on the PMP page unless overridden (M01-G4). |
| CLN-031 | All displayed metrics are approved | Homepage = live counts; PMP hero "3,000+" | — | **Partial**: "3,000+" must match the active `pmp_exam_questions` count or be approved. |
| CLN-032 | No invented testimonials remain | `config/pmp-public.php` testimonials ×3; `exam/Public.tsx` | — | **Likely Fail** (M01-G4). The homepage has none. |
| CLN-033 | Images render or show an intentional placeholder | All static refs exist; DB-uploaded images unknown | — | Partial — needs a browser crawl in staging. |
| CLN-034 | No dummy link remains | Generic social URLs `config/pmp-public.php:137-138` | — | **Likely Fail** (M01-G4). |
| CLN-035 | No unfinished public route is advertised | `GrowthLayout.tsx:38`, footer explore link, ungated simulator previews `routes/application.php:376-382` | — | **Likely Fail** (M01-G5; ties to preflight D-05). |
| CLN-036 | Old test content is no longer served | Trigger-based homepage cache generations; Redis/file app cache; CDN unknown | `tests/Feature/Navigation/*` homepage cache tests | Implemented (homepage). Other caches/CDN are Ops. |
| CLN-037 | Removed or private URLs are excluded | **No sitemap** | — | **Absent** (M01-G3). Decide: build one, or approver-recorded N/A with robots review. |
| CLN-038 | No test course is visible | Published-only + soft-delete scopes | `CourseLibraryDeletionAndDeferredAccessTest`, `LearningCourseManagementTest` — green after BUG-002/003 fixes | Implemented. Verify after cleanup. |
| CLN-039 | No approved-for-removal post remains | Soft-deleted posts excluded by model scope | `MemberContentDeletionTest`, `CommunityReportWorkflowTest` — green | Implemented. Verify after cleanup. |
| CLN-040 | Removed resources no longer resolve publicly | Post/course pages 404 via scopes; **public-disk images still resolve** | `CommunityImageVariantsTest` — 2 failures (**BUG-001**) | **Partial** (M01-G2, BUG-001). |

## 4. Gaps found by discovery

These M01-G items are design/ops gaps for owner decision. Test-run defects are tracked separately as BUG-001–003 in `DEFECTS.md` (none of the M01-G items has been opened as a BUG record yet).

| ID | Severity (proposed) | Tasks | Finding | Evidence | Smallest safe option (needs authorization) |
|---|---|---|---|---|---|
| M01-G1 | **Critical** (data integrity) | CLN-016–021, 026–028 | Hard deletes cascade: deleting a dummy post removes genuine members' comments/reactions; deleting a dummy user removes everything they own across ~67 tables; 2 restrict FKs can abort it midway in a non-transactional script | Migrations: `posts`/`comments` `author_id` cascade; `post_id` cascades into 11+ tables | Use soft delete/archive for posts/comments and deactivate accounts; any hard delete needs a reviewed, transactional, dry-run-first script listing cascade counts per ID for Aminul |
| M01-G2 | High (privacy/cleanup) | CLN-020, 040 | Deleting a post doesn't remove its stored image; public-disk images stay reachable at `/storage/...` | `ActivityAudit::deleteContent` has no Storage call; `filesystems.php:41-45` | Include exact file paths in the approval list and remove them after backup; staging test that the URL 404s |
| M01-G3 | Medium | CLN-037 | No sitemap exists; `robots.txt` allows everything | No route/file/package | Owner decision: generate a sitemap (implementation) or approve N/A with evidence |
| M01-G4 | High (public trust) | CLN-030, 031, 032, 034 | Public PMP page defaults have placeholder testimonials, unverified "3,000+" claim, generic social links, illustrative prices, payment badges with checkout off | `config/pmp-public.php` | Check DB overrides; replace via admin page (content change) or hide the PMP public page (aligned with PMP release rule) |
| M01-G5 | High | CLN-035 | Public nav advertises Exam Simulator; four ungated "preview" simulator routes | `GrowthLayout.tsx:38`; `routes/application.php:376-382` | Hide via `SiteNavigation`/`PageVisibility` admin settings, or route gate (code) |
| M01-G6 | Critical (release gate) | CLN-005–007 | No backup/restore tooling or runbook in repo | No package/script | Ops-owned `pg_dump` + storage archive + staging restore runbook |

**Correction to the preflight report (E-03, already applied there):** `scripts/phase3/` does not exist. `HomepageCacheBenchmarkTest` would therefore fail at `require_once scripts/phase3/guard.php` before reaching `migrate:fresh`, even with `PHASE3_POPULATED=1`. Still don't set that variable.

## 5. Automated test coverage

| Tests | Tasks | State (2026-12-24) |
|---|---|---|
| `tests/Feature/Launch/*` (normal + `phpunit.launch.xml`) | CLN-001–004 | **Run** — 13/13 green in mounted mode |
| `CourseLibraryDeletionAndDeferredAccessTest`, `LearningCourseManagementTest` | CLN-022–024, 038 | **Run** — 10/10 green after BUG-002/003 test fixes |
| Rest of `tests/Feature/Learning` | Courses (mostly P1) | **Run** — 7 untriaged baseline failures (`DEFECTS.md`) |
| `MemberContentDeletionTest`, `CommunityReportWorkflowTest` | CLN-019, 039 | **Run** — green |
| `CommunityImageVariantsTest` | CLN-040 | **Run** — 2 failures, BUG-001 open |
| `tests/Feature/Navigation/HomepageCacheTest.php` | CLN-036 | Not yet run |
| — | CLN-005–016, 025–029, 033 | Not provable in PHPUnit (need staging / production read-only exports, decisions or a browser crawl) |
| No test exists | CLN-020/040 public-disk image survival (M01-G2); hard-delete cascades (M01-G1) | Coverage gap |

## 6. Decisions needed (Aminul)

1. **CLN-025 / 022–024:** Is soft delete ("archive", learner records retained) acceptable, or must courses and dependents be hard-deleted?
2. **CLN-019 / 021:** Hard delete vs soft delete/deactivate for dummy posts and accounts, given the cascades in M01-G1.
3. **CLN-037:** Build a sitemap, or record approved N/A?
4. **CLN-030–035:** Should the public PMP page and simulator previews be hidden for the Free launch (which also settles PMP-001)?
5. Three course IDs and the dummy record ID lists (CLN-013, CLN-008–012) — from Nazrul's read-only export.
6. **BUG-001 owner:** linked tasks belong to Nazrul (SEC-024, CLN-040) and Pritha (COM-005); the project owner must assign one.

## 7. Status

All 40 CLN tasks remain **Open**. Automated evidence now exists for CLN-001–004 (supporting), 019, 022–024, 038 and 039, but no task meets its acceptance yet: each still needs the real IDs, approvals, staging run or route diff described above. CLN-040 has an open defect (BUG-001).

Repo changes: only the two test files for BUG-002/003 (uncommitted). No application code, configuration, data or tracker change; no deployment, charge or provider call. Test-run leftovers (`storage/framework/testing/`) were removed after each run.

---

## 8. Stage-2 automated run — 2026-12-24

- **Environment:** local, commit `bbb44204`, PHP 8.4.24 (`/opt/homebrew/opt/php@8.4/bin/php`), PHPUnit 12.5.42, SQLite `:memory:`.
- **Isolation verified before running** (bootstrapped config with the wrapper env, no DB touched): `env=testing`, config not cached, `db=sqlite :memory:`, `transactional-mail.provider=laravel`, e2a/OpenAI/Gemini/resume/interview/PMP/reCAPTCHA keys all empty, `pm-ai.enabled=false`, payments and purchases false, queue `sync`, mailer `array`.
- **Wrapper:** process-level env overrides (preflight §9) + `vendor/bin/phpunit`. A second variant omits `COMING_SOON_ENABLED` so `phpunit.launch.xml` can turn the mount on.
- **Log:** `docs/qa/evidence/logs/M01_phpunit_2026-12-24.log` (checked: no keys, passwords or emails).
- **Side effects:** none in the DB (in-memory). `Storage::fake` left `storage/framework/testing/` (one generated PNG); removed afterwards. `git status` and `bootstrap/cache` match the pre-run baseline.

| Suite | Config | Tests | Pass | Fail | Skip | Assertions |
|---|---|---:|---:|---:|---:|---:|
| `tests/Feature/Launch` | `phpunit.xml` | 13 | 9 | 0 | 4 | 130 |
| `tests/Feature/Launch` (mounted `/home`) | `phpunit.launch.xml` | 13 | **13** | 0 | 0 | 800 |
| Learning: `CourseLibraryDeletionAndDeferredAccessTest`, `LearningCourseManagementTest` | `phpunit.xml` | 10 | 6 | **3 fail + 1 error** | 0 | 79 |
| Community: `MemberContentDeletionTest`, `CommunityReportWorkflowTest`, `CommunityImageVariantsTest` | `phpunit.xml` | 16 | 14 | **2** | 0 | 285 |

The 4 skips under `phpunit.xml` are `LaunchRoutingTest`, which only runs with the mount enabled. All four pass under `phpunit.launch.xml`.

### Failure analysis

**F1 — stale test after rebrand (test defect, not app).** `LearningCourseManagementTest` lines 79, 88, 123. The payload title is "PMwaypoint Learning Fundamentals" (slug `pmwaypoint-learning-fundamentals`), but the assertions look for `pm-circle-learning-fundamentals`. Accounts for 2 failures + 1 error (`No query results`). It can't come from env overrides (pure string mismatch).

**F2 — contradictory confirmation test (test defect).** `CourseLibraryDeletionAndDeferredAccessTest:57` expects `confirmation=delete` to be rejected (422), yet line 58 expects ` dElEtE ` to be accepted. The controller regex `/\A\s*DELETE\s*\z/i` (`Admin/LearningCourseController.php:324`) is case-insensitive, so `delete` succeeds (200). **Consequence:** the test stops at line 57, so the soft-delete, unpublish, kept-enrollment, audit-event and direct-URL-404 assertions for CLN-022–024/038 **did not run**. Course-delete behaviour stays unproven by automation.

**F3 — `Cache-Control: public` on private media (app defect, proposed Medium).** `CommunityImageVariantsTest:58` expects `private, no-store` but got `no-store, public`. Root cause: `CommunityImageVariants::response()` (`app/Domain/Community/Media/CommunityImageVariants.php:74-82`) returns `response()->file(...)`, which builds a Symfony `BinaryFileResponse` with constructor default `$public = true` (`vendor/symfony/http-foundation/BinaryFileResponse.php:57-65`). That calls `setPublic()`, removing `private`. It affects every private delivery path: `PostController.php:275, 288` and `PostInteractionController.php:113` (members-only/anonymous post media, comment media). `no-store` still forbids caching, which limits exposure, but the `public` directive contradicts the privacy contract and may be mishandled by intermediaries. The failure at line 48 (`max-age=60, public` vs `public, max-age=60`) is the same root cause, only reordering. Related tasks: CLN-040 and the Community/Security media checks.
- Smallest fix option (not applied): pass `public: false` for private files (e.g. build `new BinaryFileResponse($path, 200, $headers, $public)`), or call `->setPrivate()` after creation; then update the header-order assertion.
- Retest: `CommunityImageVariantsTest` both cases green; also assert `Cache-Control` on the HTTP route for an anonymous-post image as guest and as a second member.

### Effect on CLN tasks (no status changed — automation evidence only)

| Task | Automated evidence now |
|---|---|
| CLN-001–004 | Mounted routing test green (route mount, named routes, machine endpoints outside the mount). Supports the inventory but doesn't replace the `route:list` diff. |
| CLN-019, 039 | Owner-only confirmed soft delete with audit retention: green. |
| CLN-022–024, 038 | Masked by F2 in this run. **Green after the BUG-002/003 fixes** — see the retest below. |
| CLN-040 | Private media headers defective (F3); public-disk image survival (M01-G2) not covered by any test. |

### Isolation finding (adds to preflight E-01)
A variable exported in the shell **overrides `phpunit.xml` `force="true"` values** in this setup. A wrapper `COMING_SOON_ENABLED=false` beat `phpunit.launch.xml`'s forced `true`. So a stray exported `DB_CONNECTION`/`DB_DATABASE` in a developer shell could point PHPUnit at a real database. Always run through a wrapper that pins DB/mail/provider values explicitly.

### Defects opened (2026-12-24)
F1 → **BUG-003**, F2 → **BUG-002**, F3 → **BUG-001**. See `docs/qa/evidence/DEFECTS.md`. Current status: BUG-001 Open (no fix applied); BUG-002 and BUG-003 Retest passed (test-only fixes, uncommitted).

### Retest after test-only fixes (2026-12-24)
BUG-002 and BUG-003 fixed in tests only (user-authorized, uncommitted). `CourseLibraryDeletionAndDeferredAccessTest` + `LearningCourseManagementTest`: **10/10 pass, 91 assertions**. The course-delete path now has automated evidence: admin-only, confirmation required, soft delete + unpublish, enrollment retained, `course_deleted` audit event, repeat delete 404, member direct URL 404. This supports CLN-022–024 and CLN-038 behaviour (statuses unchanged — the real course IDs and staging run are still required). Full `tests/Feature/Learning`: 70/77 pass; the 7 baseline failures are listed in `DEFECTS.md`.
