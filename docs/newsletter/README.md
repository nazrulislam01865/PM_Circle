# PMWaypoint Newsletter AI Studio — Claude Code Implementation Pack

> **Current implementation:** Later user instructions replace the four-destination prototype navigation with Backend Setup, AI Setup, Review Queue, public Newsroom, and Memory & Logs. AI Setup uses one connection for both generation stages; `/newsroom` and `/newsroom/{slug}` are public pages. The older Live Preview remains a private editorial route. See `IMPLEMENTATION_REPORT.md` and section G of `PROTOTYPE_COVERAGE_AUDIT.md` before using the historical prototype instructions below.

This pack covers the **complete four-destination Newsletter AI Studio** represented by the supplied 12 screenshots. It extends the earlier six-reference Backend Setup kit with the Review Queue, Live Preview, and Simulation dialog/result states.

## Feature identity

The user has explicitly identified this work as the **Newsletter** feature. It is separate from the existing Insights / Newsroom module. Some screenshot copy still says `AI Insights Studio`, `+ INSIGHTS`, and `Insights Feed`; preserve those strings exactly for this design pass while keeping the implementation boundary, route namespace, code ownership, and documentation under Newsletter. Do not rename or alter the existing Insights / Newsroom feature.

## Read in this order

1. `NEWSLETTER_PIPELINE_IMPLEMENTATION.md` — project audit, architecture guardrails, and end-to-end implementation sequence.
2. `SCREEN_AND_INTERACTION_CONTRACT.md` — exact screen, field, action, and state contract for Backend Setup, Review Queue, Live Preview, simulation modal/results, and Memory & Logs.
3. `DESIGN_AND_VISUAL_QA.md` — shell, theme/font token, responsive, accessibility, and screenshot comparison rules.
4. `PROTOTYPE_COVERAGE_AUDIT.md` — traceability matrix to complete during audit, implementation, and QA.
5. `reference/` — all 12 supplied screenshots, named in visual order.

## Project snapshot findings (verify in live checkout)

The uploaded `Archive 4.zip` snapshot contains Laravel 13 / PHP 8.3, PostgreSQL, React 19 + TypeScript, Inertia v3, Tailwind CSS v4, shadcn/ui / Radix, and Vite. The snapshot's root `CLAUDE.md` and `AGENTS.md` have been preserved in the `root-updates/` copies with an append-only Newsletter section.

The project uses `resources/css/app.css` to import `resources/css/pm-design-tokens.css`. The snapshot defines `--font-ui: "Inter", system-ui, Arial, sans-serif` and shared semantic typography, color, spacing, radius, and control tokens. Verify live values and use the existing theme/font controls; do not create a parallel system.

The snapshot includes `app/Services/Email/EmailService.php`, `app/Mail/InsightWeekly.php`, and `app/Jobs/DeliverInsightWeekly.php`. The weekly Insight digest is not the full configurable Newsletter publishing pipeline. Audit its semantics and reuse only generic lower-level services that genuinely match. The snapshot does not show a dedicated `newsletter` path by filename, but this must be rechecked against the user's current working tree before implementation.

## Installation / merge safety

Do not blindly overwrite existing root instruction files. Compare first:

```bash
diff -u CLAUDE.md /path/to/kit/root-updates/CLAUDE.md || true
diff -u AGENTS.md /path/to/kit/root-updates/AGENTS.md || true
```

Merge the appended Newsletter sections into the user's current root files, preserving any newer local instructions. Copy `docs/newsletter/` into the repository's `docs/` directory. Do not replace `docs/insights/` or global design files.

## First Claude Code prompt

```text
Read the root CLAUDE.md and AGENTS.md, then read every file in docs/newsletter/ and inspect all 12 reference screenshots.

First audit the current working tree, git status/diff, existing newsletter/email/article/review/publishing/AI/media/scheduler/queue/usage/logging/permission services, global AdminLayout, route conventions, Inertia page patterns, PMWaypoint design tokens and font/theme controls. Do not modify files during the audit.

Produce a traceability matrix and architecture decision record showing exact existing owners to reuse, gaps, proposed Newsletter route/page/component/controller/service ownership, and any schema changes that are genuinely necessary.

Treat this as Newsletter, not the existing Insights / Newsroom. Preserve screenshot copy, including the visible phrase AI Insights Studio, but never put Newsletter implementation in the Insights namespace or modify the existing Insights feature. Preserve the global PMWaypoint header/sidebar and build the studio top navigation inside the Newsletter body. Do not implement the Gemini/Canvas frame around the screenshots.

After the audit, proceed with complete implementation of all four studio destinations, all four setup stages, Auto and Manual modes, Review Queue editor, Live Preview feed/article detail and Desktop/Mobile preview, all four simulation scenarios and their outcomes, plus Memory & Logs. Match every visible reference element and interaction. Use existing PMWaypoint theme/font tokens and controls. Do not introduce a competing design system.

Use real persisted data and real server-side actions for production behavior. The simulation dialog must be a safe dry-run, clearly labelled as simulation, with no live campaign send, external publish, live subscriber mutation, schedule activation, or unapproved provider charge. Never invent queue items, evidence, uptime, confidence, token/cost numbers, or successful outcomes.

Run focused tests, lint/type checks, build, browser verification and screenshot comparisons. Update docs/newsletter/PROTOTYPE_COVERAGE_AUDIT.md with evidence. Preserve unrelated changes; do not stage, commit, push, or run production migrations.
```
