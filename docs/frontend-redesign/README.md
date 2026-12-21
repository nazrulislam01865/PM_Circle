# PMwaypoint Frontend Redesign — Claude Code Handoff

## Goal

Implement the approved PMwaypoint experience in the existing Laravel + Inertia + React application. The immediate first delivery is **Home and Daily Challenge only**. News & Insights and Community remain documented for later batches and must not be implemented until explicitly authorized. Treat the provided screenshots as visual references and the uploaded Master Specification V1.0 as the approved requirement set. The result must be one integrated experience with a shared shell, not unrelated page redesigns.

## Read these files in order

1. `../../CLAUDE.md`
2. `../../AGENTS.md`
3. `01_DISCOVERY_AND_IMPLEMENTATION_PLAN.md`
4. `02_SHARED_DESIGN_SYSTEM_AND_SHELL.md`
5. `03_FOUR_PAGE_DESIGN_SPECS.md`
6. `04_EXECUTION_AND_QA_GATES.md`
7. `05_FIRST_DELIVERY_HOME_AND_DAILY_CHALLENGE.md`
8. `reference/PMwaypoint_Frontend_Design_Discovery_Master_Specification_V1.0.md`
9. `reference/` screenshots

## Reference screenshot map

| Screenshot | Page | Intended use |
|---|---|---|
| `reference/home-page-reference.png` | Home | Hero, content order, editorial/community placement, growth sections, CTA and footer |
| `reference/daily-challenge-reference.png` | Daily Challenge | Today's scenario, time cue, week strip, progress, library filters and card grid |
| `reference/news-insights-reference.png` | News & Insights | Editorial lead/supporting stories, filter row, brief/editorial strip, article-card rhythm and CTA |
| `reference/community-reference.png` | Community | Compact intro/composer, three feed tabs, two-column feed/sidebar and post action row |

The screenshots are tall page captures. Their pixel width is not a reliable browser viewport measurement. Do not derive a CSS breakpoint from screenshot pixel dimensions. Capture the implementation at documented browser viewport sizes and compare visual hierarchy, proportions, content order, card density, spacing, alignment and responsive behavior.

## Important route and naming interpretation

The user-facing module name is **News & Insights**. In the supplied project archive, the public page at `/newsroom` is rendered by `NewsletterController` as `newsletter/Index`; it is the active news listing and is the correct implementation target for the supplied editorial screenshot. The older `/insights` route uses a separate Trends/Insights implementation and is marked retired in the route file. Do not confuse the route's legacy technical name with the approved UI label, and do not merge the two data stores.

Preserve newsletter detail routes, issue publishing/review, bookmarks, comments, reactions and references. Redesign only the public listing unless a minimal detail-page styling fix is required to keep navigation consistent.

## Snapshot-derived project baseline — verify again in the live repository

The supplied `Archive 2.zip` contains:

- Laravel with route definitions in `routes/application.php` and `routes/web.php`.
- Inertia Laravel 3, React 19, TypeScript 5.7 and Vite Plus (`vp`).
- `npm run check`, `npm run types:check` and `npm run build` scripts.
- Shared public layout: `resources/js/layouts/pm/PublicLayout.tsx`.
- Shared public/member header loading: `resources/js/layouts/pm/memberPublicLayoutLoader.ts`, `resources/js/components/home/v2/HomeHeader.tsx` and member navigation components.
- Shared footer: `resources/js/components/pm/SiteFooter` (verify current path/export before editing).
- Page files and controllers listed in `01_DISCOVERY_AND_IMPLEMENTATION_PLAN.md`.

The archive is a source snapshot, not a guarantee that the user's current working tree has identical code. Claude must verify every path, route and payload before changing it.

## Completion standard

A page is complete only when its information order and visible elements match the approved reference/specification, all controls have real behavior, responsive layouts work, shared navigation stays consistent, no private data leaks, relevant regression tests pass, and rendered screenshots have been compared against the supplied reference. A successful build alone is insufficient.
