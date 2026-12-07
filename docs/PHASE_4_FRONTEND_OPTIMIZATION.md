# Phase 4 — Frontend optimization handover

## Scope and release status
Implemented a public-home import boundary and optional production guest CSS projection; kept the full original CSS and all backend routes, DB queries, authentication, moderation and cache policies. No database migration, no new application dependency. Phase 3 cold path, staging burst and capacity gates remain open. G4 is **not accepted yet**: fresh client/SSR builds, browser parity and asset budgets need validation. Do not enable optimized CSS in production until approved.

## Changes
- `CatalogCourseTile`: extracted unchanged shared card markup from the full catalog, used by home/catalog/saved pages.
- `memberPublicLayoutLoader` and `app.tsx`: load member-only layout/header on appropriate page resolution, keeping guest entry independent. Keep old authenticated branch and mobile GET navigation.
- `PostPreviewMobileMenu`: existing share/save/read behavior without loading member report/edit components. Shared menu retains mobile item classes. Reaction roster, inline comments and edit dialog are loaded only when opened. Roster still uses original endpoint, cancellation, version and cursor semantics. Errors have a local close/retry-by-refresh action; no automatic retries. Member report UI remains as before, not part of guest graph.
- Below-fold home images use native lazy loading and async decoding; existing hero eager/high priority and media authorization retained. No invented image variants. Existing local search/filter behavior, navigation skeletons and initial data contract retained; no deferred prop or polling request added.
- `homepage-css.mjs`: projects compiled CSS, preserving order, tokens, utility CSS, unknown/escaped selectors, negative predicates, keyframes and cascade layers. Only known unused positive PM classes are excluded. This is conservative source analysis, not proof of runtime visual equivalence. Dynamic server-provided class names and combinations require browser testing. All original CSS remains unchanged. Build writes a content-hashed guest stylesheet and manifest entry.
- Blade selects the guest projection only for initial unauthenticated Home when `PMC_HOMEPAGE_OPTIMIZED_CSS=true`, non-HMR and a matching build exists. Other initial routes always use full CSS. The Inertia resolver loads full CSS before non-home page resolution, preserves cascade ordering, deduplicates requests and retains guest styling if the download fails. Once loaded, full CSS is reused on subsequent navigation. There is no additional page-data request.

## Measured evidence in this environment
Archive's supplied compiled manifest: 881,222 bytes JS (75 files) and 1,373,824 bytes CSS (1 file). This is the static dependency union of application entry, Home and app CSS. Projection of the supplied compiled stylesheet with updated source inventory: 454,311 bytes (66.93% smaller), 8,085 fully removed rules, 9,063 removed selectors. It exceeds 250,000-byte CSS target; new JS graph not built here. Neither is a fresh build measurement. No gzip transfer or browser performance claim.

Targeted source and unit checks: 101/101 passed. Full source suite before: 1,036/1,109 pass, 73 failures. After: 1,040/1,113 pass, same 73 failing test names, no newly failing names; four new focused tests. Existing failures must be investigated separately before broad release approval. This comparison uses Node 22.16 with global TypeScript/PostCSS in the container. Full TypeScript type checking, Laravel/SSR build and browsers could not run here because locked dependencies/vendor and network access are unavailable. Tests that refer to extracted code were redirected to its new source file without relaxing behavioral expectations.

## One-command validation (local development)
Apply the changed-files archive from project root. Keep the locally secured `package-lock.json`; the supplied source archive had stale Vite+ 1.4.0 lock data despite package.json specifying Vite+ 1.9.0 and core 8.4.0. The patch intentionally does not overwrite the lock. The validator checks and, only if needed, backs up and reconciles it. It does not change .env, reset any DB, flush Redis or deploy. It runs npm ci, audit, targeted tests, TypeScript, client build, manifest graph audit and SSR build. Asset budget failure exits nonzero, but does not stop the SSR build. Use `PHASE4_FULL_REGRESSION=1` to also run the broad suite (known baseline failures expected).

```sh
bash scripts/phase4/validate.sh > phase4-validation.txt 2>&1
```

## Optional automated browser gate
Use two isolated local read-only test servers serving the same fixture/configuration and the same new build, with `PMC_HOMEPAGE_OPTIMIZED_CSS=false` and `true` respectively. Do not use production, external APIs or personal data. Install Playwright and Chromium/WebKit in a separate QA directory if not already available; no application dependencies were added. Supply the absolute path to its `index.mjs` or make Playwright resolvable from the project. Ensure no Vite hot file is active. Use distinct configuration cache paths so flags differ. Run the browser check once with SSR disabled/unavailable and once with a verified running SSR server; separately smoke test authenticated/member routes using controlled test accounts. Example:

```sh
PHASE4_BASELINE_URL=http://127.0.0.1:18741/ \
PHASE4_OPTIMIZED_URL=http://127.0.0.1:18742/ \
PHASE4_PLAYWRIGHT_ENTRY=/absolute/qa/node_modules/playwright/index.mjs \
node scripts/phase4/browser-smoke.mjs
```

Or set the same variables and `PHASE4_BROWSER=1` for the main runner. Browser test captures screenshots and HAR for 3 viewport sizes in Chromium/WebKit, checks selected geometry/styles, no horizontal overflow, page errors, search Escape, and follows a visible course link if present. Screenshots require human visual review; WebKit is not proof of actual Safari device parity. Verify dialogs and keyboard/focus, guest/member/admin flows, all configuration states, loading failure paths, full navigation and SSR hydration. HAR can contain session tokens; keep it private and sanitize before sharing. Record LCP/CLS/INP and transferred bytes with controlled browser tooling; no synthetic lab numbers reported here.

## Deployment / rollback
After G4 and earlier gates pass, deploy source and **locally regenerated secured lock**, build with `npm ci && npm run build` (or `npm run build:ssr` for verified SSR), deploy assets and manifest together, and retain previous hashed assets during rollout. Keep `PMC_HOMEPAGE_OPTIMIZED_CSS=false` initially; only enable after measured parity and budget compliance or approved performance exception, then rebuild configuration/view cache using existing release procedure. Rollback CSS by setting flag false and refreshing config/view cache, rollback JS by restoring previous source and corresponding compiled assets. No DB migration required. Never change Phase 3 flags automatically.
