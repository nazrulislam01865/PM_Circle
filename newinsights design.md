# PMwaypoint Insights — Claude Code & Codex Implementation Guide

> **Purpose:** Turn `PMwaypoint_Insights_Interactive_Prototype.html` into a maintainable, working Insights experience inside the existing PMwaypoint application.
>
> **Repository reference:** `Archive(2).zip` supplied for this task. It is a snapshot, not proof that the current working tree is identical. Re-check every path, route, migration, and test in the live repository before editing.
>
> **Core rule:** Treat the HTML as the product/design reference. Extend the existing Insights/Career Trends implementation; do not build a second Insights system beside it.

---

## 1. What the supplied prototype contains

The prototype is a standalone HTML/CSS/JavaScript application. It demonstrates the intended administration and reader experience:

### Newsroom navigation

- Dashboard
- Create insight
- Articles
- Review queue
- Generation runs
- Publishing calendar
- Accuracy reports
- Monitoring

### Nine configuration areas

1. Editorial Profile
2. Topics & Article Types
3. Research & Evidence
4. AI Connections & Budgets
5. Writing & Presentation
6. Quality & Approval
7. Images & Media
8. Publishing & Access
9. Diagnostics & Monitoring

### Other demonstrated interactions

- Multiple creation modes: automatic discovery, URL, documents, instructions, and manual writing.
- Article editor, revisions, media controls, evidence-ledger preview, and review checklist.
- Approve, return, reject, schedule, publish, and withdraw actions.
- Reader preview with public/premium states, topic filters, save, reactions, comments, and accuracy-report entry.
- Configuration validation, save states, activation readiness, and version history.

### Important prototype limitations

The HTML is a **simulation**, not a working application backend. It uses:

- `localStorage` under the key `pmwi-v4`.
- Seeded sample articles and fabricated run records.
- Simulated provider tests, costs, evidence checks, approvals, and publication.
- Browser-only state and IDs.
- No real queue workers, database transactions, permission checks, AI requests, or scheduled jobs.

Do not copy these simulated behaviours into production. Do not embed the standalone HTML as the application page. Rebuild the experience with the project's existing React, TypeScript, Inertia, Laravel, and shared UI patterns.

---

## 2. Existing implementation found in the supplied repository snapshot

The archive already contains a substantial Insights/Career Trends feature. This is the starting point—not a blank project.

### Existing frontend

- `resources/js/pages/admin/CareerTrendSettings.tsx`
- `resources/js/pages/admin/CareerTrendReports.tsx`
- `resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx`
- `resources/js/pages/admin/TrendReports.tsx`
- `resources/js/pages/admin/TrendReportEditor.tsx`
- `resources/js/pages/trends/Index.tsx`
- `resources/js/pages/trends/Show.tsx`
- `resources/js/components/trends/InsightActions.tsx`
- `resources/js/components/trends/InsightDiscussion.tsx`
- `resources/js/components/trends/InsightSidebar.tsx`
- `resources/css/pm-insights.css`
- `resources/css/pm-trends.css`
- `resources/css/pm-trends-public.css`
- `resources/css/pm-trends-detail.css`

### Existing backend

- `app/Http/Controllers/Admin/AI/CareerTrendSettingsController.php`
- `app/Http/Controllers/Admin/AI/CareerTrendWorkspaceController.php`
- `app/Http/Controllers/Admin/TrendReportController.php`
- `app/Http/Controllers/PublicSite/InsightInteractionController.php`
- `app/Domain/Careers/Services/CareerTrendSettings.php`
- `app/Domain/Careers/Services/CareerTrendGeneration.php`
- `app/Domain/Careers/Services/CareerTrendResearch.php`
- `app/Domain/Careers/Services/CareerTrendResearchQueue.php`
- `app/Domain/Careers/Services/CareerTrendSourceSelector.php`
- `app/Domain/Careers/Services/CareerTrendSchedule.php`
- `app/Domain/Careers/Services/CareerTrendCoverWorkflow.php`
- `app/Domain/Careers/Services/CareerTrendArticleTemplate.php`
- `app/Domain/Trends/TrendReports.php`
- `app/Domain/Trends/InsightEngagement.php`

### Existing route area

The snapshot defines the admin Insights routes in `routes/application.php`, including:

- `/admin/ai/insights`
- `/admin/ai/insights/drafts`
- `/admin/ai/insights/drafts/source-test`
- `/admin/ai/insights/drafts/source-readiness`
- `/admin/ai/insights/drafts` (generation)
- Draft retry, release, cover, and delete actions
- Settings update and AI connection test/status routes
- Editorial review/approval/publish routes

It also contains public `/insights` listing/detail routes and authenticated member interaction routes.

**Do not add duplicate routes before checking the live route table and controller contracts.**

### Existing tests worth preserving and extending

Feature tests in the snapshot include:

- `tests/Feature/AI/CareerTrendSettingsTest.php`
- `tests/Feature/AI/CareerTrendAutomationTest.php`
- `tests/Feature/AI/CareerTrendResearchTest.php`
- `tests/Feature/AI/CareerTrendConnectionTest.php`
- `tests/Feature/AI/CareerTrendWorkspaceTest.php`
- `tests/Feature/Trends/InsightEngagementTest.php`
- `tests/Feature/Trends/InsightReportReviewTest.php`

Regression tests include:

- `tests/Regression/insightsPrototype.test.mjs`
- `tests/Regression/insightsEditorialConfiguration.test.mjs`
- `tests/Regression/insightsConfigurationTextLimits.test.mjs`
- `tests/Regression/insightsSettingsSavedState.test.mjs`
- `tests/Regression/insightsSettingsEnforcement.test.mjs`
- `tests/Regression/insightsGenerationReviewFlow.test.mjs`
- `tests/Regression/insightsPrototypeScheduling.test.mjs`
- `tests/Regression/insightsReportActions.test.mjs`
- `tests/Regression/insightsSharedInteraction.test.mjs`
- `tests/Regression/insightsReportReviewPage.test.mjs`

The snapshot's stack is Laravel 13, PHP 8.3-compatible Composer constraints, Inertia 3, React 19, TypeScript, Tailwind 4, shadcn/ui, PostgreSQL, and Redis. Verify the live `composer.json`, `package.json`, and lock files before relying on versions or commands.

---

## 3. Non-negotiable implementation rules

1. **Inspect before editing.** The ZIP may not match the current checkout.
2. **Reuse the existing feature.** Extend Career Trends/Insights services, routes, models, settings, and UI where they already satisfy the requirement.
3. **No parallel data model.** Do not create a second article table, draft system, provider registry, scheduler, approval workflow, or reader engagement system without a documented gap and explicit approval.
4. **No simulated production behaviour.** Remove demo-only data from production paths. Use factories/fixtures only in tests or clearly isolated local previews.
5. **No browser `localStorage` as the source of truth.** Persist application settings and editorial records through Laravel. Use React state only for transient form/UI state.
6. **No fake metrics or costs.** Dashboard and monitoring values must come from actual persisted records and usage ledgers. If unavailable, show “Not yet measured” or an explicit empty state.
7. **No AI or publishing bypass.** Preserve server-side authorization, evidence gates, quality checks, human approval, version checks, budget limits, and release safeguards.
8. **Never expose secrets.** Provider credentials remain in the existing secure credential/connection mechanism. Never return secrets to Inertia props, browser state, logs, prompts, or exports.
9. **Do not trust client-side permissions.** Every protected action must be authorized and validated on the server.
10. **Keep changes incremental.** One screen/workflow slice at a time, with focused tests.
11. **Preserve public Insights.** Do not break `/insights`, article details, member access, comments, reactions, bookmarks, subscriptions, or existing SEO behaviour while changing admin screens.
12. **No destructive environment commands.** Do not run `migrate:fresh`, `db:wipe`, production seeding, database resets, dependency-wide upgrades, or destructive Git commands.

---

## 4. Prototype-to-application mapping

Use this as the initial mapping hypothesis. Confirm each item against the current checkout and existing service contracts before implementation.

| Prototype area | Existing implementation to inspect first | Implementation direction |
|---|---|---|
| Newsroom dashboard | `CareerTrendReports.tsx`, `TrendDraftWorkspace.tsx`, AI usage/diagnostic services | Add a real summary dashboard only where a suitable page/query does not already exist. Use persisted counts and explicit date ranges. |
| Create insight | `CareerTrendWorkspaceController`, `AiEditorialController`, `/admin/ai/insights/drafts` and editorial routes | Reuse supported generation modes and server-side validation. Document unsupported modes instead of pretending they work. |
| Articles | `TrendReportController`, `TrendReports`, `trend_articles` | Reuse the current article store and editor. Do not create another article repository. |
| Review queue | `CareerTrendReports.tsx`, `TrendDraftWorkspace.tsx`, `CareerTrendWorkspaceController` | Preserve the current reviewability rules, evidence/quality checks, and exact-version approval. |
| Generation runs | Workspace history and existing `ai_requests` diagnostics | Display actual request/run records, terminal states, retry state, and recorded cost only when available. |
| Publishing calendar | `CareerTrendSettings.tsx`, `CareerTrendSchedule`, `PrepareCareerTrends` | Extend the existing scheduling logic and timezone preview. Never schedule or release an unapproved/changed version. |
| Accuracy reports | `InsightInteractionController`, `TrendReportController`, report-related tables/routes | Audit whether article-accuracy reporting already exists. Do not confuse comment moderation reports with factual-accuracy reports. Add a distinct workflow only if the gap is confirmed. |
| Monitoring | `ai_requests`, existing AI usage/diagnostic services, queue/scheduler diagnostics | Use actual data. Do not display prototype sample costs, success rates, or reader metrics as live metrics. |
| Public reader preview | `resources/js/pages/trends/Index.tsx`, `Show.tsx`, interaction components | Reuse the real public/member article pages and entitlement checks. A preview must not expose premium article bodies in HTML or API payloads. |
| Editorial Profile | `CareerTrendSettings` and its persisted settings | Map fields to existing persisted settings where semantically equivalent. Add only approved missing settings. |
| Topics & Article Types | Existing topic rotation, topic settings, article template and taxonomy | Preserve stable topic identity/history and existing selection/rotation rules. |
| Research & Evidence | `CareerTrendResearch`, `CareerTrendSourceSelector`, research settings | Reuse evidence discovery, URL validation, source identity, freshness and sufficiency rules. |
| AI Connections & Budgets | `TrendAiConnection`, shared AI connection/usage services | Reuse provider connection and budget infrastructure. Do not build a second credential manager. |
| Writing & Presentation | `CareerTrendArticleTemplate`, editorial settings | Reuse the existing article schema and renderer. Avoid introducing mandatory rigid article sections just because a prototype control exists. |
| Quality & Approval | `CareerTrendGeneration`, editorial review controller/services and review tests | Keep independent quality checks and human approval separate. Never make a client-side score sufficient for approval. |
| Images & Media | `CareerTrendCoverWorkflow`, `EditorialImageConnection` | Reuse existing cover generation, storage, validation, rights, alt-text and disclosure rules. |
| Publishing & Access | Existing scheduler, release workflow, public routes and module access | Preserve access entitlements, approval gates, canonical URLs, and exact approved-version release. |
| Diagnostics & Monitoring | Existing diagnostics, request history, usage ledger and config history | Extend observable operational data, not simulated values. |

### Field classification before adding settings

For every prototype control, classify it as one of:

- **Existing:** already persisted and enforced.
- **Derived:** calculated from existing data; do not store a duplicate.
- **Presentation-only:** useful display control, no backend setting required.
- **Gap:** genuinely missing and approved for implementation.
- **Decision required:** policy, owner, pricing, retention, or product behaviour is not yet defined.

Do not automatically persist every field in the prototype. In particular, controls marked as read-only, inherited, derived, optional, or “unset” may not require new database columns.

---

## 5. Recommended delivery plan — four phases

### Phase 1 — Repository audit and implementation map

**No production code changes in this phase.**

1. Confirm the current Git branch, working tree, and repository root.
2. Read `AGENTS.md`, `CLAUDE.md`, `README.md`, and project implementation-status documentation if present.
3. Inspect the supplied HTML prototype and list all screens, fields, interactions, validation rules, and demo-only behaviour.
4. Inspect the existing Insights routes, controllers, services, models/tables, permissions, frontend pages, styles, and tests.
5. Run or record the current relevant test baseline. Do not “fix” unrelated failures.
6. Produce `docs/INSIGHTS_PROTOTYPE_IMPLEMENTATION_MAP.md` containing:
   - Prototype screen inventory.
   - Existing implementation map.
   - Field classification matrix.
   - Reusable components/services/routes.
   - Confirmed gaps and proposed minimal changes.
   - Risks and test plan.
   - Mermaid data-flow diagram.
7. Stop and present the map for review before implementation.

**Phase 1 exit condition:** Every prototype area is classified as reuse, extend, new gap, or defer. No assumptions about new tables/routes remain undocumented.

### Phase 2 — Admin experience and configuration UI

Implement the visual and interaction structure in small slices.

Suggested order:

1. Admin Insights shell/navigation and dashboard summary.
2. Configuration navigation and the nine configuration areas.
3. Create Insight form and supported input modes.
4. Articles list and article editor.
5. Review queue and evidence/review presentation.
6. Generation history and run details.
7. Publishing calendar.
8. Accuracy-report queue, only if a real backend workflow exists or is approved.
9. Monitoring view based on available telemetry.

Rules:

- Reuse the existing Inertia layouts, design tokens, buttons, forms, tables, dialogs, and responsive patterns.
- Prefer extending `CareerTrendSettings.tsx`, `CareerTrendReports.tsx`, and existing shared components over replacing them wholesale.
- Keep form state typed and controlled. Use existing form/request patterns and display server validation errors.
- Keep navigation URLs, query parameters, pagination, filters, and back/forward browser behaviour stable.
- Use real server props for persisted state. A form may have unsaved React state, but it must not claim a save until the server confirms it.
- If a feature has no backend yet, mark it as unavailable/coming later; do not wire a fake success action.

**Phase 2 exit condition:** The UI is integrated into PMwaypoint, responsive, accessible, and connected to real read endpoints. No production-critical button is a no-op or fake simulation.

### Phase 3 — Workflow and backend integration

Connect each action to the existing backend contract.

1. **Configuration:** validate and persist only approved fields; keep settings version/audit behaviour.
2. **Provider tests:** use existing connection-test jobs/status endpoints; redact diagnostics and secrets.
3. **Generation:** dispatch through existing queue/services; use idempotency, bounded retries, budget reservations and recorded outcomes.
4. **Research/evidence:** preserve HTTPS URL validation, source identity, freshness, independence, evidence sufficiency and rights checks.
5. **Draft editing:** save revisions without overwriting prior approved/published versions.
6. **Review:** show evidence and independent quality findings; require all mandatory checks and authorized human approval.
7. **Scheduling/release:** use existing timezone-aware schedule and release gate; publish only the exact approved version.
8. **Media:** reuse existing cover workflow; validate actual image bytes/dimensions and disclosure.
9. **Accuracy reports:** create/extend a separate article-accuracy workflow only after confirming it is not already implemented.
10. **Reader experience:** reuse existing public routes and server-side premium entitlement checks.

For any missing backend capability:

- Write down the gap and why existing code cannot satisfy it.
- Propose the smallest additive schema/service/route change.
- Check existing migrations and indexes first.
- Use transactions/row locks where state transitions require them.
- Add authorization, validation, audit events, idempotency and tests.
- Do not silently change shared AI infrastructure or global settings.

**Phase 3 exit condition:** Every enabled action has a real, authorized, tested backend effect. No simulated generation, approval, cost, evidence, or publishing remains in the production path.

### Phase 4 — Regression, security and controlled rollout

1. Run focused PHP feature tests and JavaScript regression tests.
2. Run type checking, lint/check, and production frontend build.
3. Test role boundaries, CSRF, validation, rate limits, secret redaction, premium access and server-side release gates.
4. Test empty states, long titles, long article bodies, large source lists, failed providers, retries, duplicate submissions, stale revisions, timezones and mobile layouts.
5. Verify public `/insights` listing/detail and member interactions remain unchanged.
6. Use synthetic fixtures for tests; do not trigger billable AI calls in automated tests.
7. Prepare a local/staging pilot checklist and rollback plan. Do not activate automatic publishing as a side effect of deploying UI changes.

**Phase 4 exit condition:** Existing tests pass, new tests cover changed behaviour, security gates remain server-enforced, and rollout/rollback steps are documented.

---

## 6. Workflow and data flow

```mermaid
flowchart TD
    A[Admin opens Insights] --> B[Inertia page loads server-backed state]
    B --> C{Admin action}
    C -->|Edit configuration| D[Validate settings]
    D --> E[Persist approved settings + audit]
    C -->|Create insight| F[Authorize + validate request]
    F --> G[Reserve budget / idempotency key]
    G --> H[Queue research and generation]
    H --> I[Validate evidence, content and media]
    I --> J{All hard gates pass?}
    J -->|No| K[Hold / retry / return with diagnostics]
    J -->|Yes| L[Private draft ready for human review]
    L --> M[Independent checks + authorized editor]
    M --> N{Exact revision approved?}
    N -->|No| K
    N -->|Yes| O[Schedule or release approved revision]
    O --> P[Existing public Insights article store]
    P --> Q[Public/member reader pages + entitlement checks]
    Q --> R[Reader interactions / accuracy feedback]
    R --> S[Moderation and editorial follow-up]
```

### Core safety invariant

`Generated -> Evidence-checked -> Quality-checked -> Human-approved -> Exact-version released`

No UI state, client-side checkbox, AI score, scheduler event, or retry may skip a server-side transition.

---

## 7. Claude Code and Codex working method

### Shared instruction files

At the repository root:

- `AGENTS.md` is the shared implementation contract. Codex should follow it.
- `CLAUDE.md` should include `@AGENTS.md` near the top so Claude Code receives the same rules, plus Claude-specific project notes if needed.

Keep project-specific decisions in these files or in the implementation map—not only in chat history.

### Recommended division of work

Use one agent as the **implementer** and the other as the **independent reviewer** for each slice.

Good workflow:

1. Claude Code audits and writes the implementation map; Codex independently checks the map against the repository.
2. Choose one agent to implement one approved slice.
3. Ask the other agent to review the diff, tests, security, and compatibility without editing the same files.
4. Resolve review findings.
5. Run tests and commit the completed slice.
6. Alternate implementer/reviewer roles on the next slice if useful.

Do **not** ask Claude and Codex to modify the same files simultaneously. Parallel editing can overwrite changes and produce conflicting architecture.

### Prompt 1 — Audit only (use with either agent)

```text
Read AGENTS.md and CLAUDE.md first. Inspect the current repository and
PMwaypoint_Insights_Interactive_Prototype.html.

This is an AUDIT ONLY task. Do not edit application code, migrations,
routes, frontend files, or configuration.

Compare every prototype screen, configuration field and interaction with
the existing Insights/Career Trends implementation. Inspect the actual
routes, controllers, services, tables/migrations, permissions, frontend
pages, and tests. Do not assume the supplied ZIP matches this checkout.

Classify each item as:
- reuse existing
- extend existing
- new confirmed gap
- derived/presentation-only
- product decision required
- defer

Identify prototype-only simulations such as localStorage, fake providers,
sample costs, sample evidence and simulated publishing.

Create docs/INSIGHTS_PROTOTYPE_IMPLEMENTATION_MAP.md with the screen map,
field matrix, current code references, confirmed gaps, risks, test plan and
a Mermaid data-flow diagram. Do not propose duplicate tables or services
where existing infrastructure is suitable.

Report exact files inspected, tests run, test failures and uncertainties.
Stop after the audit.
```

### Prompt 2 — Implement one approved UI slice

```text
Read AGENTS.md, CLAUDE.md and docs/INSIGHTS_PROTOTYPE_IMPLEMENTATION_MAP.md.

Implement ONLY this approved slice: [NAME THE SCREEN OR WORKFLOW].

Before editing, verify the relevant live files and current Git diff.
Reuse existing PMwaypoint components, routes, services, styles and
authorization patterns. Do not replace the whole Insights module.

Use real Inertia/server data. Do not use the prototype's localStorage,
seeded sample articles, fake costs, simulated provider tests or fake
success messages in production code.

Do not add schema, routes, settings or abstractions unless the approved
implementation map identifies a confirmed gap. Preserve public Insights,
premium access, review gates and existing behaviour.

Add/update focused tests. Run the relevant tests, type check and build
checks. Report changed files, behaviour, commands/results, remaining gaps
and any migration or rollout requirement. Do not claim a test passed unless
you ran it.
```

### Prompt 3 — Independent review (reviewer agent; do not edit)

```text
Read AGENTS.md, CLAUDE.md and docs/INSIGHTS_PROTOTYPE_IMPLEMENTATION_MAP.md.
Review the current Git diff for the Insights implementation.

Do not edit files. Look for:
- duplicate models, tables, routes or services
- regressions to existing Insights/public/member flows
- fake/demo data or localStorage in production paths
- authorization, validation, CSRF, rate-limit and secret exposure issues
- bypasses of evidence, quality, human approval, version or release gates
- incorrect timezone, retry, idempotency or budget handling
- missing loading, error, empty and responsive states
- missing or weak tests

Return findings ordered by severity with exact file/line references.
Distinguish confirmed defects from questions. Check whether the changed
tests actually cover the important behaviour.
```

### Prompt 4 — Fix review findings

```text
Address only the confirmed findings from the review:
[PASTE FINDINGS].

Keep the change minimal. Do not refactor unrelated code or broaden scope.
Add regression tests for each fixed defect, run the relevant checks, and
report any finding that cannot safely be resolved within this slice.
```

---

## 8. Suggested implementation task breakdown

Create one issue/task per slice; do not ask an agent to “build all Insights” in one prompt.

| Order | Task | Expected output |
|---:|---|---|
| 1 | Audit + prototype mapping | Approved implementation map; no application code changes |
| 2 | Admin shell/navigation | Integrated responsive navigation and route structure |
| 3 | Dashboard | Real draft/review/run/publication summary with truthful empty states |
| 4 | Configuration sections 1–3 | Editorial profile, topics/types, research/evidence |
| 5 | Configuration sections 4–6 | AI/budgets, writing, quality/approval |
| 6 | Configuration sections 7–9 | Media, publishing/access, diagnostics |
| 7 | Create insight | Supported creation modes connected to existing generation endpoint |
| 8 | Article list/editor | Existing article store, revision-safe editing |
| 9 | Review workflow | Evidence, quality, checklist, authorized approval |
| 10 | Runs/calendar | Existing request history and scheduler data |
| 11 | Accuracy reports/monitoring | Only confirmed workflows and real telemetry |
| 12 | Regression and pilot | Test report, security review, rollout/rollback checklist |

If an existing page already satisfies a task, mark it as **reuse** and do not rebuild it just to match the prototype's internal structure.

---

## 9. Verification commands

First inspect the live `package.json`, Composer scripts, environment and project instructions. The following are starting points; use the exact scripts available in the current checkout.

### Repository and route inspection

```bash
git status --short
git branch --show-current
php artisan route:list --path=admin/ai/insights
php artisan route:list --path=insights
php artisan migrate:status
```

### Focused backend tests

```bash
php artisan test tests/Feature/AI/CareerTrendSettingsTest.php
php artisan test tests/Feature/AI/CareerTrendAutomationTest.php
php artisan test tests/Feature/AI/CareerTrendResearchTest.php
php artisan test tests/Feature/AI/CareerTrendConnectionTest.php
php artisan test tests/Feature/AI/CareerTrendWorkspaceTest.php
php artisan test tests/Feature/Trends/InsightEngagementTest.php
php artisan test tests/Feature/Trends/InsightReportReviewTest.php
```

### Focused regression tests

```bash
node --test \
  tests/Regression/insightsPrototype.test.mjs \
  tests/Regression/insightsEditorialConfiguration.test.mjs \
  tests/Regression/insightsSettingsEnforcement.test.mjs \
  tests/Regression/insightsGenerationReviewFlow.test.mjs \
  tests/Regression/insightsPrototypeScheduling.test.mjs \
  tests/Regression/insightsReportActions.test.mjs
```

### Frontend checks

```bash
npm run types:check
npm run check
npm run build
```

Run the focused checks after each slice, then the broader project test suite at the integration milestone. Do not alter dependencies simply to make a check pass without first identifying the cause.

---

## 10. Acceptance checklist

### Product and UI

- [ ] All implemented prototype areas have an explicit status: live, deferred, or unavailable.
- [ ] Admin navigation works with browser back/forward and direct URLs.
- [ ] Forms show persisted values, validation errors, save state and unsaved changes accurately.
- [ ] Loading, empty, success, failure and permission-denied states are present.
- [ ] Layout works at desktop, tablet and mobile widths.
- [ ] Existing PMwaypoint typography, spacing, components and layouts are reused.

### Backend and security

- [ ] Existing article, draft, request, settings and engagement stores are reused.
- [ ] No duplicate data model or provider credential store was introduced.
- [ ] Server-side authorization and validation cover every protected action.
- [ ] Secrets and private research documents are not exposed.
- [ ] AI calls are bounded by budget, retry and rate limits.
- [ ] Evidence and quality gates remain server-enforced.
- [ ] Human approval is required and tied to the exact revision.
- [ ] Scheduler cannot publish an unapproved or modified revision.
- [ ] Premium content is protected server-side, not merely hidden in React.

### Quality and delivery

- [ ] Existing public Insights pages and interactions still work.
- [ ] New behaviour has focused backend and frontend regression tests.
- [ ] Type checks, lint/check and build pass.
- [ ] No fake metrics, costs, evidence or provider success remain in production paths.
- [ ] Migration and rollback steps are documented where relevant.
- [ ] Final report lists changed files, tests actually run, failures, and remaining gaps.

---

## 11. Final instruction to both agents

The goal is **not** to reproduce a standalone HTML demo inside Laravel. The goal is to translate its approved information architecture and interactions into the existing PMwaypoint Insights product while preserving the current editorial engine, public article system, AI infrastructure, permissions, data, and safeguards.

Start with Phase 1. Do not write application code until the implementation map has been reviewed and approved.
