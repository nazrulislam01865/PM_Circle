# Module 05 — Plans, entitlements and payment controls: QA evidence

- **Date:** 2026-12-24 (Asia/Dhaka) · **Commit:** `bbb44204` (`main`) plus the uncommitted test-only fixes already in the working tree (BUG-002/003/005/006 and the AI-folder triage). No application file differs from `bbb44204`.
- **Executed by:** Claude Code (QA subagent) · **Scope:** PLAN-001 – PLAN-048 (P0 phase 1: 17; P1 phase 3: 20 → Deferred; P2 phase 4: 11 → Deferred). Owner on every row: Nazrul.
- **Method:** Static review of the plan resolver, feature matrix, module middleware, checkout/settlement services, gateway bindings, billing routes and pages, public pricing and the payment-free AI refill path. PHPUnit through the safe wrapper only (SQLite `:memory:`, provider keys blanked, all HTTP to a dead proxy). One **scratch-only probe test** (`/private/tmp/claude-501/s/960872751658/scratchpad/probe/M05M13ProbeTest.php`, not in the repo) ran the negative cases the existing suite does not cover, with default runtime flags unless noted. No real database, Artisan, browser, staging, network or payment call. No app/test/config file changed.
- **Personas (synthetic, in-memory):** guest; Free member (factory, verified, active, `onboarding_step=3`, no subscription/grant); admin (factory); a Free member who self-switches to complimentary Plus (D-03 demonstration).
- **Known findings referenced, not rediscovered:** D-03 (self-service complimentary), D-04 (payment flags / refill / wallet), D-05 / M01-G4 / M01-G5 (PMP exposure), BUG-004 (shared throttle counter), DECISION_PACK D6/D7/D8.

## 1. Summary

| Group | Rows | Proposed status | Main point |
|---|---|---|---|
| Free plan identity and assignment | PLAN-001–003 | 001 Pass-candidate · 002 Blocked (D7) · 003 Blocked (real data) | Free is intrinsic (`code='free'`); new members resolve to Free unless self-service complimentary is on (D-03) |
| Access policy (guest / Free) | PLAN-004–005 | Blocked | No approved guest/Free feature list exists to compare with; runtime matrix lives in the DB (RISK-004) |
| Free denial of paid/AI features | PLAN-006–010, 017 | Pass-candidate ×6 | Server denies Free before any AI row or HTTP call; unknown AI feature → 422 |
| Checkout and pricing | PLAN-011–013 | 011, 012 Pass-candidate · **013 Fail** | All three payment adapters are bound to `UnconfiguredGateway`, so checkout fails closed even if flags are turned on. Public `/pricing` advertises Plus/Pro prices with no approval record (M05-D1) |
| Free access to community/news/daily | PLAN-014–016 | Open | Plan gate does not block Free; functional proof belongs to the M06/M08/M09 runs |
| P1 staging/next | PLAN-018–037 | Deferred | — |
| P2 paid release | PLAN-038–048 | Deferred | — |

**Proposed new items:** M05-D1 (Medium — unapproved prices publicly advertised), M05-D2 (High when flags are on — the payment-free AI refill shows a bKash/SSLCommerz "test payment" to Free members and grants free credits; local `.env` has the refill flag on), M05-D3 (Low — before a policy is published, `EnforceModuleAccess` lets unknown/unlisted module keys through).

## 2. Key facts (file:line)

### 2.1 Plan resolution
- `CurrentMemberPlan::resolve()` (`app/Domain/Billing/Queries/CurrentMemberPlan.php:76-108`): (1) a `subscriptions` row with status `active|cancel_at_term_end`, `starts_at <= now < ends_at` and plan code `plus|pro` (`:40-51`); else (2) a `temporary_memberships` grant for `plus|pro` that is in its date window (`:29-37`), only if `SetTemporaryMembership::honoursExistingGrants()` (`pmwaypoint.complimentary_access_suspended` false); else **`free`/source `none`** (`:105-108`). Resolution runs in one query and bypasses the request memo inside transactions (`:62-64`).
- Subscriptions are created only by `PaymentSettlementService` after a verified gateway receipt (`CentralPaymentTest::test_paid_provider_receipt_creates_exactly_one_subscription`). Probe: an `active`-status subscription whose `ends_at` is in the past resolves to Free.
- `ActivateFreeMembership` (`app/Domain/Identity/Actions/ActivateFreeMembership.php:10-17`) only advances `onboarding_step` to 3. Probe: after it runs, plan = `{"code":"free","source":"none",…}`, `subscriptions=0`, `temporary_memberships=0`. An admin flag doesn't change resolution (admin also resolves to Free).
- The Free plan row: `plans.code` is `unique` (`database/migrations/2026_10_29_000001_create_pm_circle_core_tables.php:42-49`); `PlanSeeder` (`database/seeders/PlanSeeder.php:13`, called by `DatabaseSeeder:11`) creates it with `firstOrCreate(['code'=>'free'])`. The resolver never needs the row — `'free'` is a hard-coded code.

### 2.2 Feature matrix
- `ModuleAccess::value()` (`app/Domain/Billing/Queries/ModuleAccess.php:40-46`): when `membership_module_access.id=1.published` is **null**, it returns the **caller's hard-coded legacy value**, not `config/module-access.json`. The JSON is used only by the admin editor (`Admin/ModuleAccessController.php:23`) and `ModuleAccess::refill()` (`:64-70`). The legacy values in `MemberFeatureAccess` match the JSON for every key compared (exam, interview, resume_ai, course_access, lesson_ai, anonymous, activity, insights). When a policy **is** published, a missing feature key or unknown plan returns false/[] (deny).
- `EnforceModuleAccess` (`app/Http/Middleware/EnforceModuleAccess.php`): guests pass through unconditionally (`:18`); before publication everything passes except `exam_workspace`, `exam_sample`, `interview`, `activity`, `insights` (`:35`) — see M05-D3.
- `MemberFeatureAccess::allowsAi()` (`MemberFeatureAccess.php:56-73`): unknown AI feature → `min_plan` defaults to `'staff'`, which has no rank → denied.
- AI admission (`app/Domain/AI/Services/AiGateway.php:58-65`): entitlement is checked **before** `AiFeatureCatalog::get()` (`AiFeatureCatalog.php:60-68`, which also returns 404 for unknown codes) and before any `ai_requests` insert. `StartAiRequestRequest.php:18` restricts `feature` to the catalogue (unknown → 422).
- File defaults for Free: `resume_ai []`, `interview []`, `lesson_ai false`, `exam_practice/mock [0]`, `exam_ai false`, but `refill true`, `wallet true`, `exam_browse true` (D-04, D-05).

### 2.3 Self-service complimentary access (D-03, re-confirmed)
- `MembershipSettings::defaults()` (`app/Domain/Billing/Queries/MembershipSettings.php:14-16`). Under the wrapper the effective values were `temporary_paid_access_enabled=true`, `self_service_complimentary_access_enabled=true` → `signup=true, switching=true`.
- **Probe:** a Free member `POST /membership/temporary {plan: plus, months: 1}` → 302 to dashboard, plan becomes **plus** (no payment), and `GET /exams/pmp/start-options` changes from 403 to **200**. With the three flags off → 403 and plan stays Free. In `production` the `$demo` branch is off, but `PMC_SELF_SERVICE_COMPLIMENTARY_ACCESS_ENABLED`/`…_SWITCHING_ENABLED` or DB `operational_settings` can still turn it on (D7).
- Signup: `OnboardingController::choosePlan()` (`app/Http/Controllers/Onboarding/OnboardingController.php:131-142`) accepts `plus|pro` when `SetTemporaryMembership::enabled()`; the signup catalogue hides paid plans otherwise (`:165`).

### 2.4 Checkout, webhook and refunds
- Routes: `POST /billing/membership-checkout`, `GET /billing/orders/{uuid}`, `GET /billing/ai-packages`, `POST /billing/ai-checkout`, `POST /billing/ai-refill`, `GET /billing/ai-orders/{uuid}` — all under `auth, pm.member, verified, pm.onboarded` (`routes/application.php:706-719`). Guest → 401 (probe).
- **Adapters:** `payments.gateway.bkash|nagad|sslcommerz` are all bound to `UnconfiguredGateway` (`app/Providers/AppServiceProvider.php:29-34`), whose `provider()` returns `'unconfigured'` and whose `start()`/`verify()` throw `PAYMENT_GATEWAY_NOT_CONFIGURED` 503 (`app/Domain/Billing/Payments/Gateways/UnconfiguredGateway.php:13-23`). `PaymentGatewayManager::get()` rejects a provider-name mismatch (`PaymentGatewayManager.php:24-26`), so **no checkout can start in this build even with `PM_PAYMENTS_ENABLED=true`** — a real adapter must be written and bound first.
- Flag gates: `payments.enabled` (`PaymentGatewayManager.php:18-21`, `:34`), `pm-ai.purchases_enabled` (`PaymentCheckoutService.php:26`). `PMC_PAYMENTS_ENABLED` → `pmwaypoint.payments_enabled` is unused (D-04). Effective under the wrapper: `payments.enabled=false`, provider empty, `purchases_enabled=false`.
- The checkout service picks the gateway **before** opening the transaction or inserting an order (`PaymentCheckoutService.php:38-40`). Amounts come from `plan_prices`/`ai_credit_packages` server-side (`:54-81`); clients can't submit amount or status (`PaymentCheckoutController.php:15-18`).
- **Probe (Free member):** default flags → membership-checkout 503 `PAYMENT_GATEWAY_NOT_CONFIGURED`, ai-checkout 503 `PURCHASES_DISABLED`, ai-refill 503 `REFILL_MODE_DISABLED`, ai-packages `enabled=false, providers=[]`. Flags **forced on** (`payments.enabled`, provider `bkash`, purchases, redirect host) → still 503 `PAYMENT_GATEWAY_NOT_CONFIGURED` for both checkouts. `payment_orders=0`, `subscriptions=0`, `ai_credit_grants=0`.
- **Webhook:** `POST /webhooks/payments/{bkash|nagad|sslcommerz}` is registered **outside** the `/home` mount (`routes/web.php:15-18`), CSRF-exempt (`bootstrap/app.php:21`), middleware `web, throttle:30,1`. Probe: an unsigned JSON "paid" body → **503 `PAYMENT_GATEWAY_NOT_CONFIGURED`** for all three providers, with default flags and with flags forced on; `/webhooks/payments/stripe` → 404; `GET` → 405; `payment_events=0`, `subscriptions=0`. Settlement also verifies order/provider/amount/currency (`PaymentSettlementService.php:24-37`) and deduplicates events (`:38-48`) — covered by `CentralPaymentTest` with a fake adapter. Note: the rejection is "no adapter", not a signature check; real signature verification doesn't exist yet (PLAN-031/044, deferred). PHPUnit disables CSRF in tests, so the exemption is evidenced statically only. The webhook's `throttle:30,1` is an unnamed throttle (BUG-004 family).
- **Refunds:** member-facing refund paths don't exist; refunds arrive only through the webhook (`PaymentSettlementService`), which is unreachable without an adapter. Admin `POST /admin/ai/requests/{uuid}/refund-unknown` is an admin AI-credit reconciliation, not a payment refund.

### 2.5 Payment-free AI refill (D-04 detail → M05-D2)
- `AiPaymentFreeRefill::enabled()` = `pm-ai.enabled && pm-ai.payment_free_refills` (`app/Domain/AI/Billing/AiPaymentFreeRefill.php:22-25`). `ModuleAccess::refill()` is true for Free by default (`module-access.json` `refill [true,true,true]`).
- Under the wrapper `pm-ai.payment_free_refills` resolved **true** — the wrapper doesn't override it, so the value comes from the local `.env` (`config/pm-ai.php:8`, default false). The wrapper forces `PM_AI_ENABLED=false`, which is the only reason the probe saw 503 by default.
- **Probe with `pm-ai.enabled=true` + refill on:** Free member → `ai-packages enabled=true, payment_free=true, providers=["bkash","sslcommerz"]`; `POST /billing/ai-refill` → **200 `granted`, `payment_status=simulated_paid`, 100 credits**, `ai_credit_grants=1`, `payment_orders=0`.
- UI: `PlanUsage.tsx:77` and `PmpAiRefillPanel.tsx:55,68,122-136` show a "Choose a payment method" (bKash/SSLCommerz) form and a submit button. On success it says "Test payment completed; no money was collected". No money moves, but Free members get a payment-style screen and free AI credits (daily limit default 1, `config/pm-ai.php:9`).

### 2.6 Public pricing and checkout UI
- `/pricing` (guest, `routes/application.php:287` → `HomeController::pricing`) renders `OnboardingController::catalog()` (`:160-175`): every active plan with every latest active price. With `PlanSeeder` defaults the probe saw **Plus 1 mo 39 900, 3 mo 105 000, 6 mo 180 000, 12 mo 300 000; Pro 1 mo 69 900 (BDT minor units)** advertised publicly. The live DB values are unknown (admin-editable).
- `/pricing?view=checkout&plan=plus` (guest) renders `billing/MemberBilling` "Plus checkout preview" with "Catalog price", "Amount charged now: None", `checkoutConfigured=false` → "Paid checkout is not configured" (`MemberBilling.tsx:28-46`, `MemberBillingViews.php:19-31`). There is no pay button and no order is created.
- `/how-to-purchase` (guest, `routes/application.php:289`) is a public purchase guide. Both pages can be hidden by `PageVisibility` keys `pricing` / `purchase-guide` (`app/Support/Admin/PageVisibility.php:22-23`) — runtime DB setting, not checked.
- Frontend search: no page calls `/billing/membership-checkout`. Only `PmpAiRefillPanel.tsx` calls `/billing/ai-checkout`/`ai-refill`, and its button is disabled unless the server reports providers (`:55, :133`).

## 3. Task-by-task

| ID | Acceptance (verbatim) | Proposed status | Evidence | How to prove / what's missing |
|---|---|---|---|---|
| PLAN-001 | Free plan has stable ID | Pass-candidate | `plans.code` unique; `PlanSeeder:13` `firstOrCreate(['code'=>'free'])`; resolver returns literal `'free'` (`CurrentMemberPlan.php:105`); probe `free_plan_rows=1` | Owner review. Staging: confirm one active `plans` row with `code='free'` (read-only) |
| PLAN-002 | New account receives Free entitlement | Blocked (D7) | Probe: activated member → `free/none`, no rows. But with self-service complimentary on, signup can pick Plus/Pro (`OnboardingController.php:131-142`) and a member can self-switch to Plus (probe, D-03) | Staging readout: `PMC_SELF_SERVICE_COMPLIMENTARY_ACCESS_ENABLED`, `…_SWITCHING_ENABLED`, `APP_ENV`, DB `membership_module_access.operational_settings` → all off |
| PLAN-003 | Admin roles and genuine records are preserved | Blocked | No migration is needed (Free is intrinsic). Existing real `temporary_memberships`/`subscriptions` rows would keep paid access | Read-only staging/prod counts of active grants/subscriptions and admin flags before/after; Aminul decision on existing complimentary grants; backup (D4) |
| PLAN-004 | Guest access matches approved policy | Blocked | Guests bypass `EnforceModuleAccess` (`:18`); probe: guests reach `/pricing`, checkout preview, `/how-to-purchase`, `/simulators`, all PMP public pages and four previews (D-05, M01-G5) | An approved guest access list (none in repo); decisions D6 and M05-N1; staging `PageVisibility` readout |
| PLAN-005 | Approved non-AI modules are allowed | Blocked | Code defaults allow Free: profile, community, course browse, daily, trends, events browse, resume (non-AI), help | Approved Free module list plus staging readout of the published matrix (RISK-004) |
| PLAN-006 | Public API denies before model call | Pass-candidate | Probe (`pm-ai.enabled=true`, `Http::preventStrayRequests`): Free `resume_rewrite` and `resume_analyze` → 403 `NOT_ENTITLED`, `ai_requests=0`, no HTTP sent. CV extraction gated by `resumeAi` (`ResumeAssistantController.php:41`, `CvExtractionService.php:31,220-222`) | Precondition for sign-off: D7 off and published matrix keeps Free `resume_ai=[]` |
| PLAN-007 | Public API denies before model call | Pass-candidate | Probe: Free `POST /interview-preparation/start` → 403; `PlanAccessCriteriaTest` preview → 403; `interview` middleware denies (`EnforceModuleAccess.php:40`); AI gateway denies `interview_answer_review` for Free (`MemberFeatureAccess.php:67`) | Same precondition (D7, published `interview`=[] for Free) |
| PLAN-008 | Public API denies protected exam route | Pass-candidate | Probe: Free → 403 on 15 PMP member endpoints incl. `POST /exams/pmp/start` and `start-options`; 0 attempts (see M13 report §2) | Same precondition (D7, published `exam_practice/mock` Free=[0]) |
| PLAN-009 | Public API denies before model call | Pass-candidate | Probe: Free `course_starting_point` → 403 `NOT_ENTITLED`, `ask_ai` → 403; `lesson_ai` Free=false; 0 `ai_requests`, no HTTP | Same precondition |
| PLAN-010 | Unrecognized feature is denied | Pass-candidate | Probe: `feature=unknown_feature_x` → 422 (`StartAiRequestRequest.php:18`); gateway 404 `FEATURE_UNAVAILABLE` (`AiFeatureCatalog.php:62-64`); `allowsAi` → `staff` → deny; published matrix: unknown key → false | Low caveat M05-D3 (module middleware passes unknown keys before publication; keys are hard-coded in routes, not user input) |
| PLAN-011 | No public user can initiate payment | Pass-candidate | All adapters `UnconfiguredGateway`; probe: checkouts 503 with flags off **and** forced on; webhook 503; 0 orders | Staging readout of `PM_PAYMENTS_ENABLED`/`PM_AI_PURCHASES_ENABLED` (D8) and a deploy check that no real adapter binding ships |
| PLAN-012 | Public UI has no active checkout | Pass-candidate | No frontend call to membership checkout; guest checkout page is a "preview" with "Amount charged now: None"; AI refill button disabled unless providers exist | Requires M05-D2 flags off in staging (otherwise a working "test payment" form shows); visual staging check recommended |
| PLAN-013 | No unapproved pricing is advertised | **Fail** (proposed) | Probe: public `/pricing` advertises Plus 399/1 050/1 800/3 000 BDT and Pro 699 BDT (seed defaults); checkout preview shows "Catalog price"; PMP public page has illustrative prices (M01-G4); no price approval on record (PLAN-039 is P2) | M05-D1: Aminul approves the prices, or hides `pricing`/`purchase-guide` (PageVisibility) and removes price display for launch; staging readout of live `plan_prices` |
| PLAN-014 | Free member can participate | Open | Plan gate doesn't block Free (`community` true; unpublished passthrough). Functional tests exist (`tests/Feature/Community/*`) | Use the M06 Community run evidence; staging matrix readout |
| PLAN-015 | Free member can read articles | Open | `trends` true for Free; Newsroom public | Use the M08 run evidence |
| PLAN-016 | Free member can submit an answer | Open | `daily`, `daily_history` true for Free | Use the M09 run evidence (answer submission is separate from the AI evaluation quota, D-01) |
| PLAN-017 | Server denies request without provider cost | Pass-candidate | Probe: 7 Free AI requests denied (403/422), `ai_requests=0`, `Http::assertNothingSent()`; denial precedes `ai_requests` insert (`AiGateway.php:58-65`) | Same precondition (D7). Kill-switch per path: M04-G5 |
| PLAN-018 | Plan IDs can be configured without code changes | Deferred | P1 / phase 3 | — |
| PLAN-019 | Quotas are stored per plan | Deferred | P1 / phase 3 | — |
| PLAN-020 | Active, expired and cancelled states are supported | Deferred | P1 / phase 3 | — |
| PLAN-021 | Feature calls have user and usage reference | Deferred | P1 / phase 3 | — |
| PLAN-022 | Verified upgrade activates approved permissions | Deferred | P1 / phase 3 | — |
| PLAN-023 | Permissions revert at approved effective date | Deferred | P1 / phase 3 | — |
| PLAN-024 | Expired paid permission is revoked | Deferred | P1 / phase 3 | — |
| PLAN-025 | Authorized admin can configure plan rules | Deferred | P1 / phase 3 | — |
| PLAN-026 | Provider can be selected later | Deferred | P1 / phase 3 | — |
| PLAN-027 | Order has internal ID and plan reference | Deferred | P1 / phase 3 | — |
| PLAN-028 | Client amount cannot override server amount | Deferred | P1 / phase 3 | — |
| PLAN-029 | Provider reference maps to order | Deferred | P1 / phase 3 | — |
| PLAN-030 | Pending, success, failure and cancellation are distinct | Deferred | P1 / phase 3 | — |
| PLAN-031 | Only verified events are accepted | Deferred | P1 / phase 3 | — |
| PLAN-032 | Same event cannot grant entitlement twice | Deferred | P1 / phase 3 | — |
| PLAN-033 | Order status can be verified with gateway | Deferred | P1 / phase 3 | — |
| PLAN-034 | Browser redirect alone cannot grant paid access | Deferred | P1 / phase 3 | — |
| PLAN-035 | Transaction reference and status have a gated view | Deferred | P1 / phase 3 | — |
| PLAN-036 | Gated receipt shows transaction reference | Deferred | P1 / phase 3 | — |
| PLAN-037 | Refund request can be recorded | Deferred | P1 / phase 3 | — |
| PLAN-038 | Aminul approves gateway before integration | Deferred | P2 / phase 4 | — |
| PLAN-039 | Aminul approves prices, currency, limits and rules | Deferred | P2 / phase 4 | — |
| PLAN-040 | Verified success grants right entitlement | Deferred | P2 / phase 4 | — |
| PLAN-041 | Cancelled payment grants no entitlement | Deferred | P2 / phase 4 | — |
| PLAN-042 | Failed payment grants no entitlement | Deferred | P2 / phase 4 | — |
| PLAN-043 | Pending status reconciles correctly | Deferred | P2 / phase 4 | — |
| PLAN-044 | Unverified event is rejected | Deferred | P2 / phase 4 | — |
| PLAN-045 | Duplicate event has no second effect | Deferred | P2 / phase 4 | — |
| PLAN-046 | Mismatched amount does not grant entitlement | Deferred | P2 / phase 4 | — |
| PLAN-047 | Paid entitlement expires correctly | Deferred | P2 / phase 4 | — |
| PLAN-048 | Verified renewal restores permission | Deferred | P2 / phase 4 | — |

*(Deferred rows are not tested. Existing tests already exercise much of PLAN-027–034/040–046 with a fake adapter — `CentralPaymentTest`, 13 tests, all passing — which will help when phase 3/4 is authorized.)*

## 4. Test results

| Run | Files | Tests | Passed | Failed | Assertions | Log |
|---|---|---:|---:|---:|---:|---|
| Billing folder | `tests/Feature/Billing` (11 files) | 52 | 52 | 0 | 1 109 | `docs/qa/evidence/logs/M05_billing_2026-12-24.log` |
| Plan admin / public pages | `HowToPurchaseTest`, `Admin/ModuleAccessTest`, `Admin/ModuleControlTest`, `Admin/PlansAndRefundContentTest`, `Admin/PublicLaunchAndPlansSectionsTest` (run one by one) | 23 | 20 | 3 | 863 | `docs/qa/evidence/logs/M05_admin_public_2026-12-24.log` |
| QA probe (scratch only) | `scratchpad/probe/M05M13ProbeTest.php` (9 cases, `ThrottleRequests` disabled in the probe to isolate BUG-004) | 9 | 9 | 0 | 38 | `docs/qa/evidence/logs/M05_M13_probe_2026-12-24.log` (`PROBE` lines on stderr) |

Wrapper artefact: running the five admin/public files as one `--filter` over `tests/Feature` hit the 128 MB PHP memory limit (`ModuleControlTest` fatal). Run file by file, each passes or fails as shown. No product impact.

## 5. Failure triage

| Test | Line | Classification | Evidence | `git log -3` |
|---|---|---|---|---|
| `HowToPurchaseTest::test_saved_footer_resolves_only_the_old_purchase_placeholder` | L56 | STALE TEST | `PmpPublicContent::withDefaults()` now injects `footer.brand_name`/`brand_logo` (`app/Support/Exam/PmpPublicContent.php:43-44`, added `a858aa6e` 2026-11-30, last touched `dc1e836d` 2026-12-07). The test compares the whole footer with `assertSame` and doesn't expect the two branding keys. The purchase-link rewrite under test still works (first assertion passes) | test: `18813e48 2026-11-30` |
| `PlansAndRefundContentTest::test_public_pages_keep_defaults_and_admin_routes_require_permission` | L33 | STALE TEST | `compare-plans` default `community.rows` is now 9, test expects 7. Defaults live in `app/Support/Admin/PublicPageContent.php` (last changed `b802971` 2026-12-21) | test: `5c3118df 2026-11-27` |
| `PlansAndRefundContentTest::test_comparison_sections_save_independently_without_mutating_catalogue` | L53 | STALE TEST | Same cause: `learning.rows` default is now 7, test expects 5. The price-not-mutated assertion is after this line and isn't reached; it should be rechecked after the count fix | same |

Smallest fix (test-only, not applied): update the expected row counts/footer keys, or assert the specific keys instead of the full array.

## 6. Proposed defects (temporary IDs — not added to DEFECTS.md)

### M05-D1 — Paid prices are publicly advertised without an approval record
- **Related:** PLAN-013 (also PLAN-004, PLAN-039; PMP page prices are M01-G4) · **Severity:** Medium (public trust / commercial commitment; no charge possible)
- **Repro:** guest `GET /pricing` (and `/pricing?view=checkout&plan=plus`). Probe output: Plus 39 900 / 105 000 / 180 000 / 300 000, Pro 69 900 BDT minor units (seed defaults).
- **Root cause:** `HomeController::pricing()` → `OnboardingController::catalog()` (`app/Http/Controllers/Onboarding/OnboardingController.php:160-175`) publishes every active price. `PlanSeeder.php:14-15` seeds the amounts. The page is visible unless `PageVisibility` `pricing` is turned off.
- **Smallest fix:** a decision (M05-N1). Either Aminul approves the displayed prices for launch, or hide `pricing` and `purchase-guide` via the admin PageVisibility screen (no code change), or deactivate the paid `plan_prices` rows (data change — needs approval).
- **Retest:** guest `/pricing` shows only approved prices or is hidden; direct URL returns the hidden-page response.

### M05-D2 — Payment-free AI refill shows a payment-method "test payment" to Free members and grants free credits when its flag is on
- **Related:** PLAN-011, PLAN-012, PLAN-017; extends D-04/D8 · **Severity:** High if both flags are on in production (looks like a live checkout, issues AI credits to Free users at no cost); otherwise Low
- **Repro (probe `test_i`):** `pm-ai.enabled=true`, `pm-ai.payment_free_refills=true`; Free member `GET /billing/ai-packages` → `enabled=true`, providers bKash/SSLCommerz; `POST /billing/ai-refill` → 200 `granted`, `simulated_paid`, 100 credits.
- **Root cause:** `AiPaymentFreeRefill::enabled()` (`app/Domain/AI/Billing/AiPaymentFreeRefill.php:22-25`) plus Free `refill=true` (`config/module-access.json`, `ModuleAccess::refill()` `:64-70`); UI `PmpAiRefillPanel.tsx:68-90`, `PlanUsage.tsx:77`. The local `.env` resolves `pm-ai.payment_free_refills` to true (the default is false), and preflight saw `PM_AI_ENABLED=true` locally.
- **Smallest fix:** config only. Confirm `PM_AI_PAYMENT_FREE_REFILLS=false` in staging/prod, and/or publish a module-access policy with Free `refill=false` and `wallet` as decided (D8 option A already covers this; this record adds the evidence).
- **Retest:** Free member `ai-packages` → `enabled=false`; `ai-refill` → 503 `REFILL_MODE_DISABLED`; `ai_credit_grants` unchanged.

### M05-D3 — Unknown or unlisted module keys pass `EnforceModuleAccess` before a policy is published
- **Related:** PLAN-010 · **Severity:** Low (keys are hard-coded in route definitions, not user input; AI features deny unknown codes)
- **Root cause:** `app/Http/Middleware/EnforceModuleAccess.php:35` returns `$next` for any feature not in the five-key list while `published()` is null. After publication an unknown key is denied (`:42` → `ModuleAccess::value(..., false)`).
- **Smallest fix:** publish the approved policy before launch (also needed for RISK-004), or deny keys not in `ModuleAccess::definitions()`.
- **Retest:** a route with a bogus key returns 403 for a Free member.

## 7. Decisions needed

- **D7 (existing, Blocking):** self-service complimentary access. The probe shows concretely that a Free member gets Plus and PMP start-options without payment when switching is on. PLAN-002 can't pass until staging/prod values are confirmed off.
- **D8 (existing, Blocking):** payment flags. Add: `PM_AI_PAYMENT_FREE_REFILLS` resolves true locally (M05-D2). Also confirm no real gateway adapter is bound in the deploy (today all three are `UnconfiguredGateway`).
- **D6 (existing):** guest PMP exposure — affects PLAN-004.
- **New M05-N1 — Public pricing for the Free launch:** (A) hide `/pricing` and `/how-to-purchase` via PageVisibility for the Free launch; (B) keep them with prices Aminul approves now; (C) keep the comparison table but remove paid prices. QA recommendation: **A or C**, consistent with "no live checkout or charge" and PLAN-039 being a phase-4 approval.
- **New M05-N2 — Published module-access policy:** publish (and record) the approved Free/Plus/Pro matrix before launch. It controls PLAN-004/005/006–009 at runtime (RISK-004), closes M05-D3 and can turn off Free `refill`/`wallet`. Needs a read-only staging readout of `membership_module_access` id 1.
- **New M05-N3 — Existing complimentary grants (PLAN-003):** whether genuine members with active `temporary_memberships` keep Plus/Pro at launch, or `PMC_COMPLIMENTARY_ACCESS_SUSPENDED` is set (`SetTemporaryMembership::honoursExistingGrants()`).

## 8. Status

P0 phase 1 (17): **Pass-candidate 9** (001, 006, 007, 008, 009, 010, 011, 012, 017) · **Fail 1** (013) · **Blocked 4** (002, 003, 004, 005) · **Open 3** (014–016, waiting for M06/M08/M09 evidence) · P1 20 Deferred · P2 11 Deferred. Pass-candidates for 006–009/017 rely on D7 being off and the published matrix keeping Free denials, which needs one read-only staging readout. No charge, provider call, payment-detail entry, data change or code change occurred.
