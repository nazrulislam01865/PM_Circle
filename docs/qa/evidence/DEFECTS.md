# PMwaypoint QA defect log

Records use the template in `docs/qa/05_EVIDENCE_AND_DEFECT_TEMPLATES.md` §2. IDs are permanent; don't renumber. Severity is the QA proposal until the owner triages it.

**Safe reproduction command** (used for every record below; blanks real provider credentials and pins the test database — see preflight report §9). Run from the repo root:

```bash
env APP_ENV=testing COMING_SOON_ENABLED=false DB_CONNECTION=sqlite DB_DATABASE=:memory: DB_URL= QUEUE_CONNECTION=sync MAIL_MAILER=array CACHE_STORE=array SESSION_DRIVER=array PM_MAIL_PROVIDER=laravel E2A_API_KEY= E2A_SENDER_EMAIL= OPENAI_API_KEY= GEMINI_API_KEY= OPENAI_POST_CHECK_API_KEY= OPENAI_RESUME_EXTRACT_API_KEY= RECAPTCHA_SECRET_KEY= MAIL_PASSWORD= TWILIO_AUTH_TOKEN= PM_AI_ENABLED=false PHASE3_POPULATED= /opt/homebrew/opt/php@8.4/bin/php vendor/bin/phpunit <TEST_FILE> --testdox
```

After a run, delete the `storage/framework/testing/` folder that `Storage::fake` leaves behind.

| ID | Title | Severity | Type | Status |
|---|---|---|---|---|
| BUG-001 | Private community media are served with `Cache-Control: public` | Medium | Application | Open |
| BUG-002 | Course-delete test contradicts itself and hides the CLN-022–024 assertions | Medium | Test suite | Retest passed (uncommitted) |
| BUG-003 | Course-management tests use the pre-rebrand slug and hide draft/privacy assertions | Medium | Test suite | Retest passed (uncommitted) |
| BUG-004 | Unnamed route throttles share one per-user counter; a normal interview session is rejected at `finish` | Medium | Application | Open |
| BUG-005 | Production-mode password-login test sends no CSRF token and fails with 419 | Low | Test suite | Retest passed (uncommitted) |
| BUG-006 | Career-trend connection tests target the retired `/admin/ai/career-trends` path | Low | Test suite | Retest passed (uncommitted) |

---

### BUG-001 — Private community media are served with `Cache-Control: public`

- **Related task ID(s):** SEC-024 (Check private file storage), CLN-040 (Verify old dummy direct URLs), COM-005 (Test post image display)
- **Module:** Community (media delivery); verified under Module 01 and Security
- **Severity:** Medium — privacy-hardening defect. Not Critical: the response still includes `no-store`, which under RFC 9111 forbids any cache (browser, proxy, CDN) from storing it, and access is still authorized server-side. But the `public` directive contradicts the private-media contract, the existing test, and the intent of the code, and some intermediaries/CDN rules key on `public`.
- **Environment / commit:** local PHPUnit, SQLite `:memory:`, commit `bbb44204`, PHP 8.4.24, PHPUnit 12.5.42, Symfony HttpFoundation as locked in `composer.lock`
- **Synthetic persona and test data IDs:** none (unit-level service call); fixture files `comment-media/a.png` and `comment-media/a.png.w320.webp` on a faked `local` disk
- **Preconditions:** a file on the private `local` disk delivered through `CommunityImageVariants::response(..., public: false)`
- **Reproduction steps:**
  1. Run the safe command with `<TEST_FILE>` = `tests/Feature/Community/CommunityImageVariantsTest.php`.
  2. Look at `test_delivered_variant_is_private_when_source_is_private` (line 58).
- **Expected behavior:** `Cache-Control: private, no-store` for private-disk media (members-only/anonymous post media, comment media), as the code at `CommunityImageVariants.php:79-81` intends and the test asserts.
- **Actual behavior:** `Cache-Control: no-store, public`. Public media also get directives reordered (`max-age=60, public` instead of `public, max-age=60`), so `test_delivery_falls_back_to_original_when_variant_is_missing` (line 48) also fails.
- **Impact / privacy / security / data-integrity implications:** every private delivery path is affected: `app/Http/Controllers/Community/PostController.php:275` and `:288` (post media routes, including members-only and anonymous post images) and `app/Http/Controllers/Community/PostInteractionController.php:113` (comment media). Caching is still blocked by `no-store`, so no confirmed leak. The risk is misconfiguration downstream (a CDN rule that caches anything marked `public`, or a later change that drops `no-store`), which would expose members-only images across users. No data-integrity impact.
- **Root-cause evidence (file + symbol/line/test):**
  - `app/Domain/Community/Media/CommunityImageVariants.php:74-82` — `response()` returns `response()->file($path, $headers)` with a `Cache-Control` header.
  - Laravel's `response()->file()` builds `Symfony\Component\HttpFoundation\BinaryFileResponse` with constructor default `bool $public = true`. In `vendor/symfony/http-foundation/BinaryFileResponse.php:57-65` that calls `$this->setPublic()`, which removes the `private` directive and adds `public` after the custom headers are set.
  - Failing test: `tests/Feature/Community/CommunityImageVariantsTest.php:48` and `:58`.
- **Proposed smallest fix (not applied):** in `CommunityImageVariants::response()`, mark the response private when `$public === false` — e.g. build `new BinaryFileResponse($disk->path($selected), 200, $headers, $public)`, or keep `response()->file(...)` and call `->setPrivate()` (plus re-asserting `no-store`) on the private branch. For the public branch either accept Symfony's ordering in the test (assert the directives, not the string) or set the header after construction.
- **Regression tests required:**
  - Both cases in `CommunityImageVariantsTest` green.
  - New HTTP-level assertions: `GET` the `posts.private-media` route for a members-only post image and the comment-media route as (a) the owner, (b) a second member, (c) a guest. Expect authorized responses with `Cache-Control` containing `private` and `no-store` and not `public`, and unauthorized ones denied.
  - Re-run `tests/Feature/Community` and `tests/Feature/Settings` media tests for regressions.
- **Owner:** to be assigned by the project owner. Linked tasks are owned by Nazrul (SEC-024, CLN-040) and Pritha (COM-005); the code area is the Community module.
- **Status:** Open
- **Evidence:** `docs/qa/evidence/logs/M01_phpunit_2026-12-24.log` (Community section); analysis in `docs/qa/evidence/M01_CLEANUP_DISCOVERY_2026-12-24.md` §8 F3

---

### BUG-002 — Course-delete test contradicts itself and hides the CLN-022–024 assertions

- **Related task ID(s):** CLN-022, CLN-023, CLN-024 (Archive or delete first/second/third test course), CLN-038 (Verify cleaned public catalog), CLN-025 (orphan check, indirectly)
- **Module:** Cleanup and website / Courses (test suite)
- **Severity:** Medium — the application behaves consistently. But this is the only automated test of the admin course-delete path, and it aborts before checking the P0 cleanup behaviour, so release evidence for CLN-022–024/038 is missing.
- **Environment / commit:** local PHPUnit, SQLite `:memory:`, commit `bbb44204`
- **Synthetic persona and test data IDs:** factory admin and factory member (in-memory); seeded demo course slug `agile-scrum-fundamentals`
- **Preconditions:** the default seeded catalog in the test database
- **Reproduction steps:**
  1. Run the safe command with `<TEST_FILE>` = `tests/Feature/Learning/CourseLibraryDeletionAndDeferredAccessTest.php`.
  2. Look at `test_course_deletion_is_admin_only_confirmed_and_preserves_enrollment_and_audit`.
- **Expected behavior:** the test runs to completion and proves: member → 403; malformed confirmation → 422; admin with valid confirmation → 200 `deleted: true`; course soft-deleted and unpublished; enrollment retained; `activity_audit_events` `course_deleted` written; repeat delete → 404; member direct URL `/learning/courses/{slug}` → 404.
- **Actual behavior:** fails at line 57 — `confirmation=delete` expected **422**, received **200**. The test contradicts itself: line 57 expects lowercase `delete` to be *rejected*, while line 58 expects mixed-case ` dElEtE ` to be *accepted*. The controller validation `regex:/\A\s*DELETE\s*\z/i` (`app/Http/Controllers/Admin/LearningCourseController.php:324`) is deliberately case-insensitive, so `delete` is valid and the course is deleted at line 57. Lines 58–64 never run.
- **Impact / privacy / security / data-integrity implications:** none in production code. QA impact: no automated proof of soft delete, kept learner records, audit trail, or direct-URL 404 for removed courses — the core acceptance for CLN-022–024 and CLN-038.
- **Root-cause evidence (file + symbol/line/test):** `tests/Feature/Learning/CourseLibraryDeletionAndDeferredAccessTest.php:57-58`; `app/Http/Controllers/Admin/LearningCourseController.php:324`. Test and the regex were introduced in the same commit `92d4af49` ("course issue", 2026-12-01), so the line-57 case is most likely a typo for a genuinely invalid value.
- **Proposed smallest fix (not applied):** change line 57's payload to a value the case-insensitive rule truly rejects (e.g. `'confirmation' => 'DELETE NOW'` or `'remove'`), keeping the 422 assertion. Product decision to confirm: case-insensitive confirmation is intended (line 58 says yes).
- **Regression tests required:** the full test passes, with lines 58–64 executing and green; re-run `tests/Feature/Learning`.
- **Owner:** Nazrul (owner of CLN-022–024, CLN-038)
- **Status:** Retest passed (fix uncommitted)
- **Resolution (2026-12-24, authorized by user):** line 57 payload changed from `'delete'` to `'DELETE NOW'`, which the case-insensitive rule rejects; no application change. Retest: file 4/4 pass, and lines 58–64 now execute (soft delete, unpublish, kept enrollment, `course_deleted` audit event, repeat delete 404, member direct URL 404). Log: `docs/qa/evidence/logs/M01_phpunit_learning_retest_2026-12-24.log`.
- **Evidence:** `docs/qa/evidence/logs/M01_phpunit_2026-12-24.log` (Learning section); `docs/qa/evidence/M01_CLEANUP_DISCOVERY_2026-12-24.md` §8 F2

---

### BUG-003 — Course-management tests use the pre-rebrand slug and hide draft/privacy assertions

- **Related task ID(s):** CRS-001 (Show clean course catalog empty state), CLN-038 (Verify cleaned public catalog); also supports the Courses "unpublished course is not public" and "no private lesson body leak" checks
- **Module:** Courses (test suite)
- **Severity:** Medium — the application is not shown to be wrong. But three tests abort before their assertions, including the guest-visibility privacy check (`assertDontSee('PrivateLearnerNotesShouldNotLeak')`) and the draft-is-404 check, so those protections currently have no passing automated evidence.
- **Environment / commit:** local PHPUnit, SQLite `:memory:`, commit `bbb44204`
- **Synthetic persona and test data IDs:** factory admin, factory member, guest (in-memory); payload title "PMwaypoint Learning Fundamentals"
- **Preconditions:** none beyond the default test database
- **Reproduction steps:**
  1. Run the safe command with `<TEST_FILE>` = `tests/Feature/Learning/LearningCourseManagementTest.php`.
- **Expected behavior:** after an admin creates a course from `payload()`, the tests find it by its generated slug and verify: published course exists (line 79); draft returns 404 publicly and 200 after publishing (lines 86–92); guest course page loads without exposing the private lesson body (lines 116–124).
- **Actual behavior:**
  - `test_only_admin_can_create_courses_and_member_cannot_publish` — fails at line 79: no `learning_courses` row with slug `pm-circle-learning-fundamentals`.
  - `test_new_course_can_be_saved_as_draft_then_published` — error at line 88: `No query results for model [App\Models\LearningCourse]`.
  - `test_public_course_detail_does_not_expose_private_lesson_body` — fails at line 123: guest `GET /learning/courses/pm-circle-learning-fundamentals` returns 404.
- **Impact / privacy / security / data-integrity implications:** none in production code. QA impact: no current automated evidence that drafts stay hidden or that private lesson bodies are not rendered to guests.
- **Root-cause evidence (file + symbol/line/test):** `tests/Feature/Learning/LearningCourseManagementTest.php:38` sets `'title' => 'PMwaypoint Learning Fundamentals'`. The controller derives the slug with `Str::slug($data['title'])` (`app/Http/Controllers/Admin/LearningCourseController.php:161`), giving `pmwaypoint-learning-fundamentals`. Lines 80, 88 and 122 still use the old brand slug `pm-circle-learning-fundamentals`. The test was last changed in `7f710cf0` (2026-12-03); the title was evidently updated in the PM Circle → PMwaypoint rebrand without the slug assertions.
- **Proposed smallest fix (not applied):** replace `pm-circle-learning-fundamentals` with `pmwaypoint-learning-fundamentals` at lines 80, 88 and 122 (or derive it with `Str::slug($this->payload()['title'])`). No application change.
- **Regression tests required:** all six tests in the file pass, with the privacy assertion executing; re-run `tests/Feature/Learning`. A scan on 2026-12-24 found `pm-circle` literals only in this file.
- **Owner:** Nazrul (owner of the Courses and Cleanup tasks)
- **Status:** Retest passed (fix uncommitted)
- **Resolution (2026-12-24, authorized by user):** `pm-circle-learning-fundamentals` replaced with `pmwaypoint-learning-fundamentals` at lines 80, 88 and 122; no application change. Retest: file 6/6 pass, including draft-is-404-until-published and guest page not exposing the private lesson body. Combined with BUG-002: 10 tests, 91 assertions (was 6 pass / 79 assertions).
- **Evidence:** `docs/qa/evidence/logs/M01_phpunit_2026-12-24.log` (Learning section); `docs/qa/evidence/M01_CLEANUP_DISCOVERY_2026-12-24.md` §8 F1

---

### BUG-004 — Unnamed route throttles share one per-user counter; a normal interview session is rejected at `finish`

- **Related task ID(s):** SEC-035 (Check AI rate limiting), SEC-012 (Check private attempt access — its assertions are blocked by this failure); AI Interview tasks in the AI/Interview module plan (internal-only for Free launch)
- **Module:** Security and AI controls (cross-cutting routing); surfaced in AI Interview
- **Severity:** Medium — real members can be blocked mid-flow with HTTP 429 ("Too Many Requests") during ordinary use, and the side effect reaches across features, because unrelated actions count against the same limit. Not High: no data loss or exposure, recovery is automatic after the decay window, and the clearest broken flow (AI Interview) is internal-only for the Free launch. Severity should be revisited once the sweep below confirms which public flows are affected.
- **Environment / commit:** local PHPUnit, SQLite `:memory:`, array cache, commit `bbb44204`, PHP 8.4.24, Laravel 13 as locked in `composer.lock`
- **Synthetic persona and test data IDs:** factory member (in-memory); one interview session created via `POST /interview-preparation/start` with the test's `payload()`
- **Preconditions:** an authenticated member, interview module accessible (test configuration)
- **Reproduction steps:**
  1. Run the safe command with `<TEST_FILE>` = `tests/Feature/Interview/InterviewPrototypeFlowTest.php`.
  2. Look at `test_evaluation_skip_completion_and_ownership`.
- **Expected behavior:** a member who answers or skips all 5 questions and then finishes gets `200` from `POST /interview-preparation/sessions/{id}/finish`. Each route's limit is counted independently: `answer` 15/min, `finish` 10/min.
- **Actual behavior:** `finish` returns **429** at test line 69. Before that call the member has made about 11 requests to throttled interview routes (3 `finish`, 8 `answer`). They all count against one shared counter, so `finish` (limit 10) rejects the 12th. Lines 70–76 (completion state, no AI usage rows, 409 on a post-finish edit, **another member gets 404**) never execute.
- **Impact / privacy / security / data-integrity implications:**
  - **Scope:** `routes/*.php` contains **208** route-level throttles in the unnamed form `throttle:N,M` (197 in `routes/application.php`, 10 in `routes/settings.php`, 1 in `routes/web.php`). Limits range from `5,1` to `120,1` and include `5,10`. All of them share one counter per authenticated member, or, for guests, one counter per domain and IP address. Only the 57 throttles with a third key argument (`throttle:N,M,key`) and the 45 named limiters (`throttle:member-ai-submit`, `throttle:login` and so on) are isolated.
  - **User effect:** activity on one feature (reading/commenting at a `60,1` route, saving settings) consumes the allowance of a stricter route (`5,1`, `10,1`) elsewhere, giving unexplained 429s. Routes with a group-level throttle plus a route-level throttle (for example the `trends` groups at `routes/application.php:257` and `:278`) count each request twice against the same key. Guests behind a shared IP (office or mobile carrier NAT) share one counter.
  - **Security:** the throttles still limit abuse (the shared counter is stricter, not looser), so there's no weakening of rate limiting. It's a correctness/availability defect.
  - **QA:** SEC-012's cross-member 404 assertions in this test are currently unproven.
- **Root-cause evidence (file + symbol/line/test):**
  - `vendor/laravel/framework/src/Illuminate/Routing/Middleware/ThrottleRequests.php:85,98` — the limiter key is `$prefix.$this->resolveRequestSignature($request)`; with the two-argument form `$prefix` is `''`.
  - `ThrottleRequests.php:224-230` — `resolveRequestSignature()` returns a hash of only the user's auth identifier (or `domain|ip` for guests). Route, method and path are **not** part of the key.
  - Interview routes: `routes/application.php:415` (`answer`, `throttle:15,1`), `:417` (`retry`, `throttle:15,1`), `:418` (`finish`, `throttle:10,1`), all unnamed. Added in commits `72c46b58` (2026-12-11) and `b53bb0c1` (2026-12-12).
  - Failing test: `tests/Feature/Interview/InterviewPrototypeFlowTest.php:69`.
- **Proposed smallest fix (not applied):**
  - Give each throttle its own key using the existing third-argument convention already used on 57 routes, e.g. `throttle:10,1,interview-finish` and `throttle:15,1,interview-answer`.
  - Or define named limiters in `AppServiceProvider` (as done for `member-ai-submit`).
  - Fix the interview routes first, then sweep the remaining unnamed throttles, preferring a mechanical change that keeps each route's current numbers.
  - Product decision: confirm the intended per-route limits for the interview flow (5 questions plus retries and status checks must fit).
- **Regression tests required:**
  - `InterviewPrototypeFlowTest` fully green, with lines 70–76 executing, including the other-member 404 (SEC-012).
  - A new test showing that exhausting one throttled route doesn't 429 an unrelated throttled route for the same member.
  - A test that each route still returns 429 above its own limit.
  - Re-run `tests/Feature/Interview`, `tests/Feature/Community` and `tests/Feature/Settings`.
  - Static check (optional): no unkeyed `throttle:N,M` remains in `routes/`.
- **Owner:** to be assigned by the project owner. SEC-035 and SEC-012 are Nazrul's; the routing change is cross-module.
- **Status:** Open
- **Evidence:** `docs/qa/evidence/logs/M04_privacy_2026-12-24.log`; `docs/qa/evidence/M04_SECURITY_AI_DISCOVERY_2026-12-24.md` §8.1 F1. Throttle counts from `grep` over `routes/*.php` on 2026-12-24.

---

### BUG-005 — Production-mode password-login test sends no CSRF token and fails with 419

- **Related task ID(s):** SEC-004 (Check login rate limiting, as related auth coverage), SEC-017 (Check CSRF protection — this failure is incidental positive evidence); authentication tasks in the Core platform/auth module plan
- **Module:** Authentication (test suite)
- **Severity:** Low — the application behaves correctly. The test aborts before its assertions, so "password login in production sends no email code and clears the OTP challenge" has no passing evidence.
- **Environment / commit:** local PHPUnit, SQLite `:memory:`, commit `bbb44204`
- **Synthetic persona and test data IDs:** factory member with `onboarding_step = 3` (in-memory); session `member_login_challenge = ['mode' => 'otp']`
- **Preconditions:** none beyond the default test database
- **Reproduction steps:**
  1. Run the safe command with `<TEST_FILE>` = `tests/Feature/Auth/MemberEmailLoginTest.php`.
  2. Look at `test_password_login_works_in_production_without_sending_email_code`.
- **Expected behavior:** `POST /login` with valid credentials redirects to `dashboard`, the member is authenticated, the OTP challenge is cleared and no mail is sent.
- **Actual behavior:** **419** (CSRF token mismatch) at line 30; lines 31–33 never run.
- **Impact / privacy / security / data-integrity implications:** none in production code. It positively confirms that CSRF verification is active whenever the environment isn't `testing` (supporting SEC-017). QA impact: the production password-login path and its "no email code" guarantee are unproven.
- **Root-cause evidence (file + symbol/line/test):**
  - `tests/Feature/Auth/MemberEmailLoginTest.php:26` sets `$this->app->instance('env', 'production')`.
  - Laravel's CSRF middleware skips verification only when `runningUnitTests()` is true, which is `$this['env'] === 'testing'` (`vendor/laravel/framework/src/Illuminate/Foundation/Application.php:840-842`). Switching env to `production` therefore re-enables CSRF, and the test posts without a token.
  - Test last changed in `fb4752f4` (2026-12-09).
- **Proposed smallest fix (not applied):** in that test only, either add `->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class)`, or start a session token and send it (`->withSession(['_token' => 'test', ...])->post('/login', [..., '_token' => 'test'])`). The second keeps CSRF active and is preferred. No application change.
- **Regression tests required:** `MemberEmailLoginTest` 19/19 (all of `tests/Feature/Auth`), with lines 31–33 executing. Optionally add an explicit SEC-017 test: production env, `POST /login` without a token → 419.
- **Owner:** Nazrul (owner of the SEC and auth tasks), unless the project owner assigns otherwise
- **Status:** Retest passed (fix uncommitted)
- **Resolution (2026-12-24, authorized by user):** `tests/Feature/Auth/MemberEmailLoginTest.php:28-30` now puts `_token` in the session and sends the same `_token` with the POST, so CSRF stays enforced (the preferred option above); no application change. Retest: `tests/Feature/Auth` **19/19, 163 assertions** (was 18/19, 157), with lines 31–33 executing (authenticated, OTP challenge cleared, no mail sent). Log: `docs/qa/evidence/logs/M04_retest_Auth_2026-12-24.log`.
- **Evidence:** `docs/qa/evidence/logs/M04_auth_2026-12-24.log`; `docs/qa/evidence/M04_SECURITY_AI_DISCOVERY_2026-12-24.md` §8.1 F2

---

### BUG-006 — Career-trend connection tests target the retired `/admin/ai/career-trends` path

- **Related task ID(s):** SEC-031 (Check prompt injection from news sources), SEC-039 (Check AI kill switch, indirectly via diagnostics); Newsroom/Insights admin tasks in the relevant module plan
- **Module:** Security and AI controls / Newsroom admin (test suite)
- **Severity:** Low — the application isn't shown to be wrong. But 3 of the file's tests abort before their assertions, so provider persistence, invalid-input rejection, metered diagnostics without a draft, and the safe-error message on provider authentication failure have no passing evidence.
- **Environment / commit:** local PHPUnit, SQLite `:memory:`, commit `bbb44204`; `Http::preventStrayRequests()` active in the test, plus the network-blocking proxy in the wrapper
- **Synthetic persona and test data IDs:** factory editor/admin (in-memory); `CareerTrendSettings::defaults()` with topics `job_demand`, `AI governance`
- **Preconditions:** none beyond the default test database
- **Reproduction steps:**
  1. Run the safe command with `<TEST_FILE>` = `tests/Feature/AI/CareerTrendConnectionTest.php`.
- **Expected behavior:** `PUT` settings redirects with persisted values; `POST …/connection-test` returns 200 with a pending receipt for the Gemini and OpenAI cases.
- **Actual behavior:** **405 Method Not Allowed** in:
  - `test_custom_topics_and_provider_persist_and_invalid_inputs_fail` (line 48);
  - `test_gemini_diagnostic_uses_real_adapter_with_metering_and_no_draft` (line 73);
  - `test_openai_authentication_failure_reports_safe_error` (line 95).
- **Impact / privacy / security / data-integrity implications:** none in production code. QA impact: SEC-031-related coverage from this file and the safe-error behaviour on provider authentication failure are unproven.
- **Root-cause evidence (file + symbol/line/test):**
  - `tests/Feature/AI/CareerTrendConnectionTest.php:18` — `private const URL = '/admin/ai/career-trends';`.
  - `routes/application.php:630-632` — `/career-trends/{path?}` under the admin AI prefix is now a **GET-only** legacy redirect (`career-trends.legacy`), so `PUT`/`POST` give 405.
  - The live routes are under `/insights` (for example `POST …/insights/connection-test`, `routes/application.php:648-649`; status at `:650-651`).
  - Same class of defect as BUG-003: test paths not updated after a rename (Career Trends → Insights/Newsroom).
- **Proposed smallest fix (not applied):** point the test's `URL` (and any derived paths) at the current settings and connection-test routes, ideally via `route('admin.career-trends.…')` names, so future renames don't break it. Confirm the current settings-update route name before editing. No application change. Don't reactivate the retired path; Newsroom is the release surface.
- **Regression tests required:** `CareerTrendConnectionTest` fully green with all assertions executing; re-run `tests/Feature/AI` (currently 63/67).
- **Owner:** Nazrul (owner of the SEC tasks), unless the project owner assigns otherwise
- **Status:** Retest passed (fix uncommitted)
- **Resolution so far (2026-12-24, authorized by user):** `tests/Feature/AI/CareerTrendConnectionTest.php:19` `URL` changed to `/admin/ai/insights`. One constant covers every call in the file, including the status GET, and a subagent triage confirmed the change is correct and complete. Retest: the 405s are gone; `test_custom_topics_and_provider_persist_and_invalid_inputs_fail` and `test_openai_authentication_failure_reports_safe_error` now **pass**.
- **Remaining failure (separate cause, not the URL):** `test_gemini_diagnostic_uses_real_adapter_with_metering_and_no_draft` L78 expects a second identical POST to return the same `request_id`. Since commit `6dcfcfd6` (2026-12-17), `TrendAiConnection` runs the request inline via `DB::afterCommit(... AiExecutionService::execute ...)` (`app/Domain/AI/Services/TrendAiConnection.php:137-143`) instead of queueing it. The first request is already `completed` when the second POST arrives, and reuse only matches `queued`/`running`, so a new id is correct app behaviour. The test was last changed in `266cde70` (2026-12-15), before that commit. **Proposed test fix (not applied):** drop the second POST and the manual `execute()`; assert `completed`, the tokens and 3 faked sends straight after the first POST; cover in-flight reuse separately with a pre-seeded `queued` row. Note: a repeat admin connection test now makes a second metered call, capped by the named `admin-ai-diagnostic` limiter.
- **Final retest (2026-12-24, authorized by user, applied by a subagent and reviewed):** the L78 test now asserts `completed`, 65/21 tokens, a finalized allocation and `Http::assertSentCount(3)` straight after the first POST. In-flight reuse is still covered with a pre-seeded `queued` row carrying the same fingerprint (the next POST returns its uuid; the send count stays 3). The other-editor 404 is kept. File **3/3 pass**. Log `docs/qa/evidence/logs/M04_retest2_AI_2026-12-24.log`.
- **Same stale path elsewhere (fixed in the AI-folder pass below):** `CareerTrendResearchTest.php` L151, L388, L534, L551 and `FeatureSettingsTest.php` L33, L318 still use `/admin/ai/career-trends/...`; see the Module 04 AI-folder triage below.
- **Evidence:** `docs/qa/evidence/logs/M04_ai_2026-12-24.log`; retest `docs/qa/evidence/logs/M04_retest_AI_2026-12-24.log`; `docs/qa/evidence/M04_SECURITY_AI_DISCOVERY_2026-12-24.md` §8.1 F3–F5

---

## Known baseline failures (not yet triaged as defects)

Found on 2026-12-24 when running all of `tests/Feature/Learning` after the BUG-002/003 fixes: **77 tests, 70 pass, 6 failures + 1 error**. They're in files not touched by those fixes and are independent of the safe-env overrides (signature/response-shape/route mismatches). They look like tests that weren't updated after application changes, but each could also be a real regression, so they need triage before they're classified.

| Test | Line | Message (abridged) |
|---|---|---|
| `CourseAuthoringImportTest::test_manual_create_persists_all_lesson_content_without_exposing_mcq_answers` | 66 | `resources` has size 0, expected 1 |
| `CourseLearningWorkspaceTest::test_completion_notes_and_certificate_are_member_scoped_and_idempotent` | 155 | prop `snapshot.metrics.courses` missing |
| `CourseLearningWorkspaceTest::test_course_without_certificate_still_records_completion_and_badges` | 182 | prop `snapshot.metrics.courses` missing |
| `CoursePracticeContentTest::test_member_practice_has_exact_configured_questions_and_scoring_is_server_side` | 119 | expected 403, got 404 |
| `CoursePracticeContentTest::test_saved_answers_are_scored_when_timer_expires` | 146 | expected redirect, got 404 |
| `CoursePracticeContentTest::test_unpublished_question_is_not_available_and_attempt_does_not_shrink` | 169 | session missing `errors` |
| `CourseDynamicManagementTest::test_card_recommendation_counts_match_detail_and_member_lists` (error) | 99 | `DemoCourseCatalog::savedFor()` now needs 3 arguments, test passes 1 |

Most are Courses P1 (phase 3) surfaces; CLN-038 / CRS-001 aren't directly affected. Log: `docs/qa/evidence/logs/M01_phpunit_learning_retest_2026-12-24.log`.

**Module 04 AI-folder fixes applied (2026-12-24, authorized by user):** the triaged test-only fixes below were applied by four subagents, each confined to its own files. I reviewed every diff: only `tests/Feature/AI/*` changed, and no app, config, route, migration or seeder file. Every removed check was replaced with an equivalent or stronger one, and all `Http::assertSentCount`/`assertNothingSent`, 403/404, budget-denial, rollback and no-charge checks were kept. Two checks were relaxed, both because diagnostics now run inline (`6dcfcfd6`), so the old states can no longer occur: `FeatureSettingsTest` dropped the repeat-POST idempotency step and the `finalized=false` allocation check (in-flight reuse is still covered in `CareerTrendConnectionTest` and `DynamicAiProviderTest`). Checks added: the `FeatureSettingsTest` L33 admin 403 negatives now execute (3 actors × 11 forbidden requests), and there's a new `assertNotSent` for the isolated key. The trend output quality/duplicate/truncation gates (`OUTPUT_TRUNCATED`, `TREND_TEMPLATE_MISMATCH`, `TREND_REPEATED_CONTENT`, `TREND_QUALITY_BELOW_MINIMUM`) are exercised again.

**Retest:** `tests/Feature/AI` **306 tests, 303 pass, 3 fail, 3357 assertions** (was 276 pass, 3065 assertions); `tests/Feature/Auth` 19/19. Log `docs/qa/evidence/logs/M04_retest2_AI_2026-12-24.log`. Remaining failures, all left on purpose:

| Test | Line | Why it's left | Needs |
|---|---|---|---|
| `CareerTrendResearchTest::test_search_results_do_not_claim_human_verification_and_deduplicate` | 182 | A cited `evil.com` source is now stored (no publisher block list) | Owner security-policy decision **M04-G8** (SEC-031) |
| `FeatureSettingsTest::test_daily_review_unknown_outcome_allows_fresh_budgeted_test_without_reconciliation` | 288 (was 267) | The provider breaker blocks a fresh admin diagnostic for 60 s after a 503 | Owner product decision |
| `FeatureSettingsTest::test_workspace_feature_switches_are_reflected_in_pmp_settings` | 117 | Newly reached after the setup-command fix. `FeatureSettingsController::pmp()` passes the raw DB `enabled` value (`0`/`1`) to the page; the test expects a strict boolean | Small **app-side** cast (`(bool)`) or a looser test check — needs a decision; not security-relevant. Candidate Low application defect |

**Original triage of the full `tests/Feature/AI` folder (2026-12-24)** — kept for traceability; the fixes above resolve 27 of these 30: **306 tests, 276 pass, 30 fail** (log `docs/qa/evidence/logs/M04_retest_AI_2026-12-24.log`). The result is identical with `PM_AI_ENABLED=true` (keys still blank, network still blocked), and four read-only subagent triages ruled out the wrapper for every failure: each test fakes its HTTP (most also call `Http::preventStrayRequests()`) and sets its own keys. No repo file was changed by the triage; reproductions used scratch copies outside the repo. Key claims were spot-checked against the code. **29 are stale tests and 1 needs a product decision; no application defect was found**, but the triage raised one policy risk and two coverage gaps (below). None involves BUG-004.

| File | Failing tests (line) | Cause | Proposed test fix (not applied) |
|---|---|---|---|
| `AiWorkspaceTest` | L273, L340, L448 | Since `b53bb0c` (2026-12-12), `AiCredentialDiagnostic.php:35-38` checks the provider cooldown (`AiHttp::record`, `AiHttp.php:238-247`) **before** price, duplicate and budget checks. The test's second call reuses a secret that just failed, so it gets the cooldown code (auth failed / `PROVIDER_PERMISSION_DENIED` / `PROVIDER_UNAVAILABLE`). Stricter, not weaker: no extra provider request is sent | Use a fresh secret or `travel(61)->seconds()` before the repeat; keep `Http::assertSentCount` |
| `DynamicAiProviderTest` | L43 | `AiGuidedConnection.php:56` requires the `scenario_generate`/`daily_challenge_review` rows that only `DailyChallengeAiSeeder` creates; the test never seeds | `$this->seed(DailyChallengeAiSeeder::class)` |
| `FeatureSettingsTest` | L33 | `/admin/ai/daily-challenge` now redirects to `/workspace`; `/career-trends` is a legacy redirect | Use `/admin/ai/daily-challenge/workspace` and `/admin/ai/insights` |
| | L57, L80, L96 | `pmp:configure-ai-chat --local-test` deliberately retired (`ConfigurePmpAiChat.php:35-38`, "Zero-credit chat is retired") | Call with explicit rate/credit options as `PmpLocalTestBootstrapTest` does |
| | L145, L209, L239 | Safety screening is now a Responses classifier returning `{allowed:bool}` (`ProviderSafety.php:181-185`); the fakes return generation payloads (→ `MODERATION_UNAVAILABLE`). L145 also assumes queueing, but diagnostics run inline; L209 also expects a retired `/moderations` call | Classifier-aware fakes; drop the L145 idempotency step; assert a `/responses` classifier call |
| | L267 | **Product decision:** after a faked 503 the provider breaker blocks a fresh diagnostic for 60 s (`AiHttp.php:138-158`, added `9aa05105` after the test) | If the 60 s block is intended for admin diagnostics, add `travel(61)->seconds()` |
| | L318 | POST to `/career-trends/connection-test` → legacy GET-only route (405) | Use `/admin/ai/insights/connection-test` |
| `CareerTrendConnectionTest` | L78 | See BUG-006 (inline execution since `6dcfcfd6`) | See BUG-006 |
| `CareerTrendAutomationTest` | L49 | `266cde70` removed the too-few-sources skip; flow is now research-then-cancel; test doesn't enable `trend_draft` | Rewrite for the new flow |
| `CareerTrendCoverDeliveryTest` | L42 | `/pm-trends/*` now 301-redirects to `/insights/*` (`routes/application.php:274`) | Use `/insights/...` URLs (verified passing in a scratch copy) |
| `CareerTrendResearchTest` | L153 | Stale `career-trends` POST (405); also the admin brief now reaches `admit()` by design (`6dcfcfd6`) | New URL + brief assertion (product to confirm brief in prompt) |
| | L181 | No domain allowlist in `CareerTrendResearch::candidate()` since `266cde70`; a cited `evil.com` source is now stored | Expect 3 **or** restore a block list — **policy decision (see below)** |
| | L383 ×2, L523, L586, L434 | Schema v5 (`d9e63bea`, 2026-12-18) needs 13 more section keys; fixture `structuredArticle()` lacks them, so output fails as `INVALID_AI_RESPONSE` before quality/duplicate checks. L434 then also needs a baseline `trend_articles` count (8 seeded) | Add null keys to the fixture (verified passing); baseline count. Stale URLs at L151, L388, L534, L551 will then also need fixing |
| `PmpLocalTestBootstrapTest` | L36, L64, L73, L82 | Migrations now seed 8 `ai_features` rows; tests assume an empty table | Assert deltas or filter to `pmp_*` codes (verified passing) |
| `CentralFeatureLimitsTest` | L56 | Updates `daily_challenge_review`, which only the seeder creates | Seed `DailyChallengeAiSeeder` (verified passing). **Not D-01** — the real cap is `daily_challenge_settings.max_reviews_per_user_daily` |
| `CourseStartingPointTest` | L116 | Named limiter `member-ai-submit` (6/min per user) works as designed; test sends 10 POSTs | `RateLimiter::clear` per loop or fewer requests (verified passing) |
| `DailyChallengeRecoveryTest` | L208 | Command now prints `EDITORIAL_DAILY_BUDGET_REACHED` (`AiBudgetService.php:84`, added 2026-12-18/19). Rollback guarantee holds: draft stays `failed`, no recover audit row, one faked call | Expect the new code |

**Risks raised by the triage (for owner review; not opened as BUG records):**
1. **SEC-031 policy risk — no publisher allow/block list for trend research.** Any publisher the search cites can enter evidence and model context, gated only by the cited-URL check and moderation (`CareerTrendResearch.php:41-58`; `excluded_domains` removed at `CareerTrendSettings.php:114`; `preferred_domains` is only a model hint). Decision: accept, or restore a block list.
2. **Coverage gap — AI output-quality checks silently not running.** The schema-v5 fixture drift means the quality, duplicate and truncation output-check tests in `CareerTrendResearchTest` haven't exercised those checks since 2026-12-18.
3. **Coverage gap — admin authorization negatives not running.** `FeatureSettingsTest` L33 stops before its non-admin / unverified-admin / suspended-admin 403 checks (since ~2026-11-30), so SEC-006/007 evidence from that file is missing until the test is fixed.
