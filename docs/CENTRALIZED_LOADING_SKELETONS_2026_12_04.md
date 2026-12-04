# Centralized skeleton loading

## Architecture

- `resources/js/components/loading/layouts.json` is the single layout and route registry. All 123 existing React page components have a mapping; 68 reusable layout variants cover related page types. Inactive page components also have initial-render mappings, but no new routes are created.
- `skeletonLayout.ts` renders the trusted static presentation definitions for navigation and inline loading. `NavigationSkeleton.tsx` observes the existing Inertia 3.10 visit lifecycle at app level. It does not initiate requests, alter routing, or replace mounted React page components.
- `resources/views/initial-loading.blade.php` uses the same registry for the initial HTML shell. Already-rendered SSR content takes precedence. The skeleton cannot appear before the server returns the first HTML response. The previous blue Inertia navigation progress indicator is retained.
- `ContentSkeleton.tsx` reuses the renderer for existing feed pagination loading flags. Other existing local action indicators (AI typing, save, uploads, exam timers) are unchanged.
- `resources/css/pm-loading.css` defines the single shimmer animation, uses the existing design tokens, supports dark mode and reduced-motion preferences, and adjusts grids based on available content width.

## Lifecycle

Foreground GET navigation displays the destination-specific layout only if a request lasts at least 250 ms. Fast visits do not flash placeholders. Header and navigation remain outside the overlay wherever a content area exists. Query-changing visits in recognized listing pages use a results-only skeleton when the result container exists. Unknown routes, same-page editor changes, missing result containers, background requests, downloads, and mutations retain the existing behavior/progress indicator. Unique Inertia visit IDs prevent a late completion from removing a newer overlay; cleanup restores the current page's interaction state. No controller, query, model, migration, API, or dependency was added or changed. No artificial delay is added to real content rendering.

## Verification and deployment

- `node tests/Regression/loadingSkeletonStaticCheck.mjs`: passed (123 component mappings, 68 layout definitions, 49 representative route cases and 13 non-page exclusions).
- Six touched/new TypeScript modules: transpile syntax diagnostics passed.
- PHP block in the Blade partial: syntax check passed.
- Isolated Chromium checks with existing compiled project styles plus the new CSS: 340 layout/viewport combinations passed (320, 390, 768, 1024, 1440px). Mocked Inertia 3 lifecycle verified fast/slow visits, result-only overlay, cancellation, concurrent background requests, rapid navigation, preservation of input values, cleanup, initial SSR precedence and reduced-motion styling. These are not full Laravel integration tests or pixel-perfect comparisons against every live page.
- Full dependency installation/build could not be completed: the offline npm cache lacked `yuku-parser`, and `vp` was not installed. The environment's Node 22.16.0 is also below Vite Plus 1.4.0's supported Node 22.18 minimum. Build on the project's supported Node version before using the new skeletons.

```sh
npm run build
php artisan optimize:clear
```

No migrations are required. The source archive preserves the original compiled frontend assets; rebuild to activate the update. Runtime session, cache, logs and Inertia devtools snapshots are omitted from the full source ZIP. Retain your existing `.env` and storage on deployment.
