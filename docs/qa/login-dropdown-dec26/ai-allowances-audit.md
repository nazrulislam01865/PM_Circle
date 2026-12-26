# Member AI request allowances and credit behavior

## What to configure in the admin panel

1. Open **Admin → AI Management → Request allowances**, or **AI usage management → Request allowances** (route `/admin/ai/usage-management?tab=requests`; the deployment's existing application prefix is retained).
2. In **Free member AI allowances**, choose a scope:
   - **All member AI combined**: an additional per-member ceiling across member AI features.
   - **PMP / exam AI (combined)**: one combined pool for PMP question explanations and follow-up tutoring.
   - **Course AI (combined)**: one combined pool for Find Your Starting Point and the Course AI Assistant. Historical, lesson-scoped Ask AI records also count; unrelated general Ask AI does not.
   - **Résumé AI (combined)**: one pool for analysis, writing suggestions and extraction.
   - **Daily Challenge answer review**, **Interview answer review**, or each exact member feature listed in the selector.
3. Choose **Reset period**, set **Maximum AI responses per period**, optionally enter **Output tokens per period**, enter the reason and click **Save allowance**. For example, PMP combined → Daily → 2 allows at most two admitted PMP requests in total, not two explanations plus two follow-ups; Course AI combined → Weekly → 5 caps course requests across its covered operations.
4. For a personal rule, select **All members** or **New members** (joined in the past seven days), select the member, and save an **Individual AI allowance**. It replaces the corresponding Free-plan scope for that member; other global, module and feature rules continue to apply. No wallet balance or membership role is changed by saving a quota.
5. If a feature is not permitted by the member's current plan, use the separate **Manage module access policy** link to **Module access** and publish the authorized access matrix. An allowance never unlocks a plan-restricted feature. Staff need the correct quota-management and member-assignment permissions.

One selected period per scope is supported: Daily (local midnight), Weekly (Monday local midnight), or Monthly (first day local midnight), all Asia/Dhaka calendar boundaries converted to UTC for counting. Different scopes can have different periods, and all applicable ceilings are enforced. A second rule for the same scope replaces the previous period rather than accumulating a parallel limit. Zero requests stops new requests. Blank output-token limit means no additional cap for that scope. Pending/unknown requests reserve the full output ceiling, and every logical request is counted once; failed/cancelled requests release reply capacity but retain accounted provider output. Providers, roles and access restrictions remain unchanged.

The exact-feature setting, not a group rule alone, replaces the legacy per-feature daily default. Daily Challenge defaults to one review per Free member per day (a prior non-default site setting is preserved by its migration); one review per first challenge answer and discussion reply behavior remain governed by the challenge workflow. Increasing the period cap does not turn subsequent discussion comments into additional AI reviews. Newsroom/newsletter generation and course outline/lesson generation are staff-only editorial/authoring operations, never Free-member quota operations.

## Charges and credits

- A request allowance is a **hard cap**, not a package of complimentary credits. When it is exhausted the server returns an allowance error (429) before new credits are charged or a provider is called.
- Daily Challenge answer review has tariff zero and remains zero; its AI provider usage is still metered for platform cost. PMP, course assistant/recommendation and other wallet-priced AI operations have their approved positive tariffs, including from the first metered request. Résumé writing and interview evaluation meter by their existing pricing rules.
- **Plan credits & limits** controls existing credit grants, limits and plan allowance settings. Free starter credits are one-time grants (not automatic recurring top-ups); paid-plan grants follow the existing approved subscription/complimentary cycle rules. **Credit pricing** controls tariffs. Authorized admins may grant credits for an individual; this does not purchase credits or bypass the quota.
- There is no new automatic purchase, debit for overage, or “N complimentary requests then charge” policy. Real paid checkout still requires commercial release, initialized gateway, permissions and configuration; this revision does not enable payment/refills or change tariff semantics.

## Verification

- Existing baseline: `MemberPeriodAllowanceTest.php` and `AdminRequestAllowanceDirectoryTest.php` passed **6 tests / 109 assertions**.
- Added module-scope regression run: **7 tests / 142 assertions**, including shared module totals, combined output tokens, explicit-feature and global precedence, per-member override, legacy lesson-scoped Ask AI history, unrelated chat exclusion, resume-extraction coverage, user and plan separation, and admin scopes accepted by the existing controller. PHP syntax passed.
- New module keys fit the existing unique audience/feature string columns and preserve the request-usage lookup index. No migration is necessary. Existing rules, wallet entries and entitlements are not rewritten.
- Compiled Chromium administration check: **12/12 passed** using the final client manifest and isolated local database/account fixtures. The feature selector displayed All, PMP/Course/Résumé combined and individual member AI operations while excluding staff editorial/authoring operations. Free PMP/day=2 with 3,000 output tokens, Course/week=4 with 5,000 tokens, and Daily Challenge/month=3 with 9,000 tokens saved through real admin PUT requests and retained on page reload. All/New tabs included/excluded the expected fixtures. A personal PMP weekly rule (7 responses, 7,000 tokens) saved and persisted independently. No uncaught JavaScript errors or external provider calls. Evidence: ai-allowances-browser-results.json (includes SHA-256 of the exact compiled manifest), ai-allowances-free-browser.png, ai-allowances-member-browser.png.

### Source references

- `app/Domain/AI/Services/AiMemberPeriodLimits.php`: catalogue / stable module scopes, calendar computation, admission query and output-token room.
- `app/Http/Controllers/Admin/AI/MemberPeriodLimitController.php`: validation, role-gated audited writes, All/New directory.
- `resources/js/components/admin/ai/AiPeriodAllowances.tsx`: administrator scope/period controls; `resources/js/pages/admin/AiUsageManagement.tsx`: directory and module access link.
- `app/Domain/AI/Services/AiGateway.php`: fresh plan and module eligibility, quota, concurrency, budget and wallet hold before dispatch; `AiDirectUsage.php`: member résumé extraction uses the same limits.
- `app/Domain/AI/Services/AiFeatureCatalog.php`: member/staff feature distinction, positive credit tariff requirements.
- `database/migrations/2026_12_24_000210_create_ai_member_period_limits.php`: stable existing storage key and first Daily Challenge policy.
