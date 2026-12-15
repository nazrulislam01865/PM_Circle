# Membership phase 1 - foundation

Source: Archive(7).zip and PMwaypoint Membership Implementation Plan, phase 1 (page 5). This update retains the existing Laravel monolith, tables, plan codes, price versions, payment verification, roles and AI wallet. No migrations, new dependencies or Redis authorization cache are introduced. No policy is automatically published.

## Configuration and access

Existing dated complimentary terms are honored independently of signup/switching. The existing public method `SetTemporaryMembership::enabled()` means signup eligibility; `switchingEnabled()` means member switching. `adminGrantsEnabled()` controls the existing administrator validity-edit operation. `honoursExistingGrants()` controls resolution, directory badges and existing AI complimentary allowance eligibility. The new deployment flags are:

| Environment key | Default | Effect |
|---|---|---|
| `PMC_ADMIN_COMPLIMENTARY_GRANTS_ENABLED` | true | Permit existing admin grant validity edits, subject to staff authorization |
| `PMC_COMPLIMENTARY_ACCESS_SUSPENDED` | false | Emergency suspension of complimentary access, issuance and switching (paid subscriptions unaffected) |
| `PMC_SELF_SERVICE_COMPLIMENTARY_ACCESS_ENABLED` | false | Existing signup opt-in |
| `PMC_SELF_SERVICE_COMPLIMENTARY_SWITCHING_ENABLED` | false | Independent member switching opt-in |
| `PMC_TEMPORARY_PAID_ACCESS_ENABLED` | true | Existing local/testing-only demo behavior; ignored in production |

**Before deploying:** review existing production flags and unexpired complimentary rows. A dated term previously hidden solely by the signup flag will now be honored. If those grants must remain suspended, explicitly set `PMC_COMPLIMENTARY_ACCESS_SUSPENDED=true` before deployment. If switching was previously set true while signup was false, switching now operates independently; leave it false unless explicitly intended. No automatic changes to terms or credits are performed. Operational settings UI belongs to phase 3.

## Request-scoped membership resolution

`CurrentMemberPlan` is registered as a scoped service. Resolve active paid subscription first, then valid complimentary grant, then Free. Existing `user_id/status/ends_at` subscription index and unique `temporary_memberships.user_id` support the reads. No additional index without measured need. Nontransactional reads for the same user reuse one snapshot; cached active terms expire at the half-open end boundary. Financial transactions and explicit fresh reads bypass and evict the snapshot. Existing signup/switch, administrator term edit, paid settlement/reversal and policy publication invalidate their respective snapshots. AI admission checks again under its existing user lock before reservation; queued execution rechecks the current membership and matrix, including when executed synchronously. This intentional extra check is not a general page-read overhead. No new queue or lock is introduced.

Expected resolver-only SQL counts (four calls for a single member in one nontransactional request, not benchmarked in this environment): paid 4 -> 1; Free/complimentary with grant lookup 8 -> 2. Transactional security paths deliberately do not reuse pre-lock snapshots. New `MembershipResolverQueryTest` checks actual query counts on an isolated test database. Do not extrapolate this to entire-page latency or concurrent users without staging load tests.

## Existing permission authority

Reuse `StaffAccess`, `EnsureAdministrator`, `EnsureAdminPermission`, and `config/admin-access.php`. Membership routes already have `membership.view`, `membership.assign`, `membership.manage`; access matrix routes already have `member_access.view`, `member_access.manage`. No new roles or automatic broadening of privileges. ModuleAccessController now uses that same authority instead of AI credit permissions. Existing UI disables save/edit actions for read-only staff. AI allowance amounts remain centrally managed and cannot be written from the membership matrix. Existing revision lock and allowance revision check are preserved.

## 38-criterion traceability inventory

The following is a static implementation map, not an endpoint-by-endpoint runtime certification. The existing matrix, fallback behavior, public access and ownership checks are intentionally unchanged until publication parity and approved business rules are established. `MemberShell`/`MemberFeatureAccess::forPlan` feed shared navigation affordances; some fine-grained criteria are only enforced at action level and do not have separate UI affordances. No new gates are inferred from labels.

| Criterion | Backend anchor / intended UI surface | Phase 1 handling |
|---|---|---|
| profile | settings routes, EnforceModuleAccess; profile navigation | preserve |
| profile_import | settings import/upload/apply routes; profile import | preserve |
| profile_privacy | profile ownership/privacy settings; privacy controls | no independent commercial gate identified; keep safety controls available |
| onboarding | OnboardingController, onboarding middleware; signup steps | no independent commercial gate identified; keep onboarding available |
| account | settings account routes; account navigation | preserve |
| community | community route middleware; feed navigation | preserve |
| anonymous | StorePostRequest; post composer | preserve |
| activity | ActivityLogController, AccountFeatureController; activity/badges | preserve |
| insights | AccountFeatureController, MemberDashboardStats; profile insights | preserve |
| course_browse | learning catalog middleware, DemoCourseController; course browse | preserve |
| course_access | MemberFeatureAccess::allowsCourse, CourseAccess; course tiers | preserve |
| learning_progress | learning progress routes, CourseLearningController; My Learning | preserve |
| course_qa | LessonInteractions, course review routes; discussion/reviews | preserve |
| course_pdf | CourseResourceController, CourseLearningController; resources | preserve |
| certificate | certificate routes; certificates | preserve |
| lesson_ai | MemberFeatureAccess::allowsAi, LessonAiSessionController; lesson assistant | preserve explicit matrix authority |
| exam_browse | public exam catalog and entry middleware; exam navigation | preserve |
| exam_practice | MemberFeatureAccess::examOptions, PmpExamController; practice options | preserve |
| exam_mock | MemberFeatureAccess::examOptions, PmpExamController; mock options | preserve |
| exam_review | PmpExamController and review routes; review screen | preserve |
| exam_analytics | MemberFeatureAccess::examAnalytics, history routes; analytics | preserve |
| exam_ai | MemberFeatureAccess::allowsAi, exam AI routes; question AI | preserve |
| scenario | legacy scenario criteria and AI feature minimums; standard scenarios | no distinct current standard-library gate verified; do not map to Daily Challenge |
| daily | scenario page/response routes; Daily Challenge | preserve |
| daily_history | ScenarioController, MemberFeatureAccess::allowsAi; past responses | preserve |
| trends | Insights routes, DeliverInsightWeekly; Insights | preserve |
| event_browse | event list/detail/register routes; events | preserve |
| event_create | EventPreviewController; event creation | preserve |
| event_registrants | EventPreviewController; registrant list | preserve |
| resume | resume routes, MemberFeatureAccess; resume builder | preserve |
| resume_ai | MemberFeatureAccess::resumeAi, CvExtractionService; resume AI | preserve |
| interview | MemberFeatureAccess::interviewCounts, StartInterviewRequest; question count | preserve |
| interview_feedback | InterviewController, AI access, answer routes; feedback | preserve |
| interview_results | results routes; historical interview results | preserve |
| tokens | AiAllowancePolicy and wallet; allowance display | AI policy authoritative, not editable here |
| refill | ModuleAccess::refill, checkout/refill services; refill controls | preserve |
| wallet | wallet/ledger/limits/usage routes; Plan & Usage | preserve |
| help | help routes and SupportController; Help Centre | preserve |

`course_starting_point` has no approved standalone AI entitlement criterion; preserve its existing `course_browse` AND legacy minimum check. Unmapped `ask_ai`/scenario AI operations retain legacy minimum-plan checks. Do not automatically grant or revoke access by inferring mappings. Runtime endpoint/UI parity remains a release gate. Phase 2 credit transition/expiry reconciliation and membership event history, Phase 3 admin redesign, Phase 4 payments and Phase 5 production verification are not implemented here.

## Verification and release

PHP syntax: all 19 changed/new PHP files passed `php -l`. Targeted Node source-contract tests: 12/12 passed (membership validity, consolidated AI plan configuration, payment free refill). The original membership contract had a stale assertion expecting two calls to the same predicate and assuming a single line; corrected the assertion to verify delegation and allow formatting. Full Laravel tests could not execute: `vendor/autoload.php`, Composer and PHP database drivers are absent; internet DNS unavailable. TypeScript/build could not execute successfully: node dependencies are absent. Rebuild the existing frontend assets before deployment. No production connection or load test was performed.

On your dependency-installed local/staging checkout (test DB only):

```bash
php artisan test --filter='MembershipFoundationTest|MembershipResolverQueryTest|MembershipValidityTest|PlanAccessCriteriaTest|ModuleAccessTest|StaffAccessTest|CentralPaymentTest|AiComplimentaryGrantTest|TemporaryMembershipRateLimitTest|AiGatewayIntegrityTest|AiPaymentFreeRefillTest'
node --test tests/Regression/membershipValidity.test.mjs tests/Regression/consolidatedAiPlanConfiguration.test.mjs tests/Regression/paymentFreeRefill.test.mjs
npm run types:check
npm run build
```

Run the complete regression suite and compare existing access/terms before release. No new migration is required for this patch; if the baseline archive already has pending migrations, review and run them separately. After approved staging verification, use the existing deployment process, `php artisan optimize:clear`, rebuild existing caches as applicable, `php artisan queue:restart` and restart persistent application workers if used. Do not deploy stale bundled frontend assets. Roll back code/config together if needed; no database rollback is required for this patch. No production data has been changed.
