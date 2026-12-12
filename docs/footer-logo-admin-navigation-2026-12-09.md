# Footer logo and responsive admin navigation

## Scope
- The existing branding form now accepts an independent footer logo, using the same admin authorization, validated image upload, transactional revision check and public branding disk. The optional `footer_logo_path` lives in the existing `site_branding` JSON record. No migration is needed. The branding cache version is bumped to avoid older cached payloads; existing homepage configuration generation invalidation remains in place.
- The common public footer selects the separate logo if available. Missing/unconfigured artwork uses the existing website brand. Header logos, favicon, member compact footer, error pages, certificates, email branding and footer navigation are not changed. Choose a transparent PNG or WebP with light lettering for the existing dark footer. Reset uses the website logo again and does not delete stored assets.
- The admin sidebar has category headings and retains every existing destination, submenu, active state and independent desktop scroll. At viewport widths up to 58rem it opens as a fixed, independently scrolling drawer, with touch-sized controls, backdrop, scroll locking, Escape dismissal, focus containment and return, and background inertness. At larger widths the desktop sidebar remains sticky. No authorization, route, database or API changes are needed.

## Apply to the existing project
Unzip the patch into the project root. Preserve `.env`, `storage`, dependencies and local settings. Stop a running Vite dev server if using compiled assets. Run:

```sh
php artisan optimize:clear
npm run build:ssr
```

If the SSR service is running, restart it with the existing local or deployment process. Check `public/storage` and run `php artisan storage:link` only when the link is missing. Do not delete runtime storage. No migration is required.

## Verification
```sh
node --test tests/Regression/footerLogoAdminDrawer.test.mjs tests/Regression/siteBranding.test.mjs tests/Regression/adminSidebarPersistence.test.mjs tests/Regression/footerNavigationRelocation.test.mjs
php artisan test --filter=SiteBrandingTest
npm run types:check
```

Manually upload a light footer logo under Website & navigation > Site branding, save, and visit public pages. Confirm the website header and favicon remain unchanged. Reset the footer logo and confirm the normal brand returns. On narrow screens open the navigation, scroll, expand submenus, select a destination, dismiss via backdrop or Escape, and resize to desktop. Check active highlighting and scroll preservation.

Source-level regression tests, PHP syntax, TSX transpilation and an isolated Chromium CSS layout fixture were checked. Full dependency-backed Laravel tests, React runtime/browser interactions and the production build must be checked locally. The original archive already contains an outdated header regression assertion that disallows the existing NotificationBell; notifications were not modified.
