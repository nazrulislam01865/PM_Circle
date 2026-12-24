# PMwaypoint QA — Decision pack for Aminul

- **Date:** 2026-12-24 · **Prepared by:** Claude Code (QA) · **Commit:** `bbb44204` plus uncommitted test-only fixes
- **Covers:** open decisions from the preflight, Module 01 (Cleanup) and Module 04 (Security & AI). Other modules haven't been run yet.
- **What this is not:** not a release decision. Claude Code doesn't issue go/no-go (AGENTS.md). Each item gives the facts, the options and a QA **recommendation**; the decision and its record belong to you.

**How to answer:** reply with the item number and option letter (e.g. "D3: B"), plus any condition. Items marked **Blocking** stop the tasks shown from ever reaching Pass until decided.

Evidence files (all in `docs/qa/evidence/`): `PREFLIGHT_REPORT_2026-12-24.md`, `M01_CLEANUP_DISCOVERY_2026-12-24.md`, `M04_SECURITY_AI_DISCOVERY_2026-12-24.md`, `DEFECTS.md`.

## Summary

| # | Decision | Severity | Blocks | QA recommendation |
|---|---|---|---|---|
| D1 | Trend-research publisher policy (M04-G8) | High | SEC-031 | B — restore a block list before Insights automation runs in production |
| D2 | 60 s provider breaker on admin diagnostics | Low | 1 test; ops UX | A — keep the breaker |
| D3 | Daily Challenge cap and Dhaka day (D-01) | **Blocking** | DC-016/020–022/025/026/031/032 | A — cap 1 + authorize the timezone code fix |
| D4 | Backup and restore before any cleanup (M01-G6) | **Blocking** | CLN-005–007, all deletions, SEC-043 | A — ops runbook + staging restore first |
| D5 | Hard vs soft delete for dummy data (M01-G1) | **Blocking** | CLN-016–028 | A — soft delete/deactivate |
| D6 | PMP public exposure (D-05, M01-G4/G5) | **Blocking** | PMP-001, CLN-030–035 | A — hide public PMP page, nav link and previews |
| D7 | Self-service complimentary paid access (D-03) | **Blocking** | PLAN/INT/PRO/PMP gates | A — confirm off in staging/prod |
| D8 | Payment flag assurance (D-04) | **Blocking** | Free-launch no-checkout rule | A — verify the real gates, retire the unused flag |
| D9 | HTTPS, Secure cookies, proxies (M04-G1) | **Blocking** | SEC-001, SEC-003 | A — staging verification, env fix if needed |
| D10 | Malware scanning of uploads (SEC-025) | Medium | SEC-025 | A — record the risk; scanner later |
| D11 | AI budget alert (SEC-038) | Medium | SEC-038 | B — accept hard caps for Free launch, alert in phase 3 |
| D12 | Admin audit scope (SEC-044, M04-G6) | Medium | SEC-044 | A — define the launch list |
| D13 | Security headers / CSP (M04-G2) | Medium | none directly | B — basic headers now, CSP later |
| D14 | Central AI kill switch (M04-G5) | Medium | SEC-039 | A — test every path now; central guard later |
| D15 | Newsletter HTML sanitizer (M04-G7) | Medium | SEC-015/033 | A — accept with the canary tests now passing |
| D16 | Defect owners and fix authorization | — | BUG-001, BUG-004, candidate BUG-007 | See item |
| D17 | Authorizations for QA work | — | SEC-040/042/045, DC-017/027, staging tasks | See item |
| D18 | Housekeeping (commit, tracked rules, workbook, sitemap) | Low | CLN-037, traceability | See item |

---

## Security and AI (Module 04)

### D1 — Trend-research publisher policy (M04-G8) · High
- **Finding:** Insights/trend research accepts any publisher the web search cites. `CareerTrendResearch::candidate()` (`app/Domain/Careers/Services/CareerTrendResearch.php:41-58`) checks only URL validity, date window and summary. The admin `excluded_domains` setting was removed (`CareerTrendSettings.php:114`, commit `266cde70`), and `preferred_domains` is only a hint to the model. A test that expected an untrusted `evil.com` source to be dropped now fails (3 stored, 2 expected).
- **What still protects:** sources must be URLs the search actually cited (invented URLs are dropped), moderation screening, the prompts treat source text as data, the schema/quality/duplicate gates (now tested again), and human review before release.
- **Risk:** a low-quality or hostile page can become evidence and model context for an article published under the PMwaypoint name (prompt injection via source text, SEC-031; misinformation).
- **Options:**
  - **A.** Accept the current behaviour; record the risk; change the test to expect 3.
  - **B.** Restore an admin-managed **block list** (code change, small), and keep the test as written.
  - **C.** Use an **allow list** of trusted publishers only (strongest; reduces coverage).
- **QA recommendation:** **B** before trend automation runs in production; **C** if Insights articles are presented as authoritative. If trend automation is off for the Free launch, the decision can be deferred, but please confirm that it's off.

### D2 — 60-second provider breaker on admin diagnostics · Low
- **Finding:** after a provider returns 5xx, `AiHttp` blocks that key + endpoint for 60 s (`app/Domain/AI/Support/AiHttp.php:138-158`, commit `9aa05105`). An admin re-running "test connection" during that minute gets `PROVIDER_UNAVAILABLE` with a retry time instead of a fresh, budgeted test. A test written earlier expects an immediate retest (`FeatureSettingsTest` L288, left failing on purpose).
- **Options:**
  - **A.** Keep the breaker for everyone, including admins; update the test to wait 61 s.
  - **B.** Exempt admin diagnostics from the temporary 5xx block (they're still budgeted and metered).
- **QA recommendation:** **A.** It is cost and provider protection, and the screen already tells the admin when to retry.

### D10 — Malware scanning of uploads (SEC-025) · Medium
- **Finding:** no scanner exists. Uploads are limited to images (jpg/png/webp/gif) for members and PDF/Office for admins, with content-type and size checks, and are stored under generated names. No SVG/HTML/executables are allowed.
- **Options:**
  - **A.** Record the risk and accept it for the Free launch (the acceptance text allows "or risk recorded").
  - **B.** Require a scanner (e.g. ClamAV) before launch, at least for admin document uploads.
- **QA recommendation:** **A**, with B added to phase 3 for document uploads.

### D11 — AI budget alert (SEC-038) · Medium
- **Finding:** global/feature daily and monthly **hard caps** exist (`AiBudgetService.php`) and were confirmed working in tests (rollback holds). No threshold alert or notification exists.
- **Options:**
  - **A.** Build an alert (e.g. at 80 % of the daily cap) before launch.
  - **B.** Accept hard caps as the launch control; mark SEC-038 as approved N/A for phase 1; build the alert in phase 3.
- **QA recommendation:** **B**, because AI Interview and Resume are internal-only at launch.

### D12 — Admin audit scope (SEC-044, M04-G6) · Medium
- **Finding:** audit records exist for AI admin actions, membership/module-access policy and content/course deletion. Homepage, navigation and many content edits are not audited.
- **Options:**
  - **A.** Define the launch list of audited admin actions; QA tests one per area; gaps become defects.
  - **B.** Accept the current coverage for launch.
- **QA recommendation:** **A.** At minimum: user/role changes, membership/plan, module access, AI settings, deletions, payment settings.

### D13 — Security headers / CSP (M04-G2) · Medium
- **Finding:** no site-wide CSP, X-Frame-Options or Referrer-Policy (only on resume export).
- **Options:**
  - **A.** Full CSP before launch.
  - **B.** Add `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy`, `X-Content-Type-Options` and HSTS at the web server now; design the CSP later (it needs to work with Vite and inline SVG).
  - **C.** Defer all.
- **QA recommendation:** **B.**

### D14 — Central AI kill switch (M04-G5) · Medium
- **Finding:** `pm-ai.enabled` is checked separately on each call path (execution service, CV extraction, newsletter, daily cover, PMP help). It works where checked, but the shared HTTP client has no global guard.
- **Options:**
  - **A.** Accept per-path checks; QA proves SEC-039 by testing every path with AI off and stray requests blocked.
  - **B.** Add a central guard in `AiHttp::client()` (code change).
- **QA recommendation:** **A** now, **B** as hardening in phase 3.

### D15 — Newsletter HTML sanitizer (M04-G7) · Medium
- **Finding:** public newsletter pages render AI-written HTML through a custom allowlist sanitizer (`NewsletterArticleSanitizer`). The script/`onerror`/`javascript:` canary tests pass.
- **Options:**
  - **A.** Accept, with the canary tests as the regression guard.
  - **B.** Replace it with a maintained sanitizer library.
- **QA recommendation:** **A** for launch; consider B later.

### D9 — HTTPS, Secure cookies, trusted proxies (M04-G1) · Blocking for SEC-001/003
- **Finding:** the app doesn't force HTTPS or trust a proxy, and the session cookie is only `Secure` when `SESSION_SECURE_COOKIE=true`. `.env.example` ships `APP_DEBUG=true` and `LOG_LEVEL=debug`.
- **Options:**
  - **A.** Authorize QA to check staging response headers (redirect, HSTS, `Set-Cookie` flags, error page with debug off). Fix by env/web-server config if missing.
  - **B.** Add app-level enforcement (code).
- **QA recommendation:** **A**, and confirm that production sets `SESSION_SECURE_COOKIE=true`, `APP_DEBUG=false` and a non-debug `LOG_LEVEL`.

---

## Release-policy items (preflight)

### D3 — Daily Challenge cap and day boundary (D-01) · Blocking
- **Finding:** the release rule is 1 successful evaluation per user per **Asia/Dhaka** day. Code default/seed is **10** (`2026_11_17_010000_add_daily_challenge_ai_settings.php:18,24`), and the window is the **UTC** day (`AiGateway.php:183-192`). The UTC day resets at 06:00 Dhaka, so it's wrong both ways around midnight. No test covers the cap or the Dhaka boundary.
- **Options:**
  - **A.** Set cap = 1 in the published settings (admin config) **and** authorize a code fix to use the Dhaka day, with a boundary test.
  - **B.** Change the release rule to match the code.
- **QA recommendation:** **A.** Cap = 1 alone does not satisfy the rule.

### D7 — Self-service complimentary paid access (D-03) · Blocking
- **Finding:** `MembershipSettings.php:14-16` turns on self-service complimentary access in local/testing or via `PMC_TEMPORARY_PAID_ACCESS_ENABLED` (default true) / `PMC_SELF_SERVICE_COMPLIMENTARY_ACCESS_ENABLED`. Eligible terms would unlock Plus/Pro features (AI Interview, Resume, PMP).
- **Options:**
  - **A.** Confirm both flags and any DB `operational_settings` are off in staging/prod; QA verifies a Free member can't self-grant.
  - **B.** Change the code default to off.
- **QA recommendation:** **A** now; **B** as a safe default.

### D8 — Payment flag assurance (D-04) · Blocking
- **Finding:** the real checkout gates are `PM_PAYMENTS_ENABLED` and `PM_AI_PURCHASES_ENABLED`. `PMC_PAYMENTS_ENABLED` is **not used anywhere**, so setting it gives false assurance. The Free plan file defaults enable `refill`/`wallet`.
- **Options:**
  - **A.** Confirm the two real gates are off in staging/prod, the free-refill flag is off, and the published module-access policy disables refill/wallet for Free. Remove or document the unused flag.
  - **B.** Accept as is.
- **QA recommendation:** **A.**

### D6 — PMP public exposure (D-05, M01-G4, M01-G5) · Blocking
- **Finding:** Free users can't start PMP attempts (server-side check). But `exam_browse` is on for Free and guests, so the public PMP pages, `/simulators`, four ungated "preview" routes and the "Exam Simulator" nav/footer links are visible. Public PMP page defaults contain placeholder testimonials, an unverified "3,000+" claim, generic social links, illustrative prices and payment badges while checkout is off.
- **Options:**
  - **A.** Hide the public PMP page, previews and nav/footer links for the Free launch (admin settings where possible).
  - **B.** Keep them public with real, approved content.
- **QA recommendation:** **A.** This matches "PMP hidden, implemented last" and settles PMP-001 and CLN-030–035.

---

## Cleanup (Module 01)

### D4 — Backup and restore before any cleanup (M01-G6) · Blocking
- **Finding:** there's no backup/restore tooling or runbook in the repo. CLN-005–007 and every deletion depend on it; SEC-043 (backup access) can't be tested.
- **Options:**
  - **A.** Ops provides a `pg_dump` + storage archive and a tested restore to staging, with evidence, before any cleanup.
  - **B.** Proceed without it (not recommended; contradicts the release rule).
- **QA recommendation:** **A.**

### D5 — Hard vs soft delete for dummy data (M01-G1) · Blocking
- **Finding:** hard deletes cascade widely. Deleting a dummy post removes real members' comments and reactions; deleting a dummy user touches about 67 tables, and 2 restricting foreign keys can abort a non-transactional script midway. Deleted post images stay public (M01-G2).
- **Options:**
  - **A.** Soft delete / archive posts, comments and courses, and deactivate accounts; remove the listed image files after backup.
  - **B.** Hard delete with a reviewed, transactional script and an exact ID list.
- **QA recommendation:** **A.** Also needed: the 3 course IDs and dummy-record ID lists (CLN-008–013) from Nazrul's read-only export.

---

## D16 — Defect owners and fix authorization

| Defect | Status | Decision needed | QA recommendation |
|---|---|---|---|
| BUG-001 — private community media sent with `Cache-Control: public` (Medium) | Open | Owner: Nazrul (SEC-024, CLN-040) or Pritha (COM-005); authorize the small fix | Assign one owner; authorize the fix (one function) |
| BUG-004 — 208 unnamed route throttles share one per-user counter; interview `finish` returns 429 (Medium) | Open | Authorize the fix (give each throttle its own key), interview routes first, then a sweep | Authorize; cross-module owner to assign |
| Candidate BUG-007 — PMP settings page receives `enabled` as `0`/`1`, not booleans (Low, `FeatureSettingsController::pmp()`) | Not yet opened | Open it and authorize a one-line `(bool)` cast, or accept | Open and fix (trivial, not security-relevant) |
| 7 Learning baseline failures (`DEFECTS.md` → Known baseline failures) | Untriaged | Authorize triage | Triage when the Courses module runs |

BUG-002, 003, 005 and 006 are fixed in tests (retest passed); see D18 for committing them.

## D17 — Authorizations for QA work

1. **Dependency audits (SEC-040/041):** run `composer audit` and `npm audit`. They send the dependency list (no code or secrets) to the public advisory services. Yes / no.
2. **Staging access** for SEC-001/003/018/029/042/045 header, cookie, secret-storage, DB-grant and log-permission checks, and for the D3/D6/D7/D8 published-settings checks. Read-only, with synthetic accounts.
3. **Isolated PostgreSQL test target** for the concurrency tasks (DC-017/027; SQLite can't prove row locks).
4. **Full-history secret scan** (e.g. gitleaks) of the repo, run locally.

## D18 — Housekeeping

1. **Commit the test-only fixes:** 14 test files, uncommitted (BUG-002/003/005/006 and the AI-folder fixes). Approve committing them to a branch for review.
2. **Tracked rules:** `CLAUDE.md` and `AGENTS.md` are gitignored (G-01). Should they be tracked so every reviewer sees the same QA rules?
3. **Workbook:** the 462-task `.xlsx` isn't in the repo (G-02). Where is the source of truth for tracker status?
4. **Sitemap (CLN-037, M01-G3):** none exists and `robots.txt` allows everything. Build one, or record an approved N/A?

---

**Decision record:** please reply with "D#: option", plus any condition. QA will copy each decision into the risk register and tracker notes with the date and your name, and re-plan the affected tasks.
