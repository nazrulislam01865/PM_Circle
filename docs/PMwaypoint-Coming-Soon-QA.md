# PMwaypoint Coming Soon — staging update

Apply this wrapper-free update to a clean copy of the latest PMwaypoint Design Merge Full Source ZIP (SHA-256 `f723bbf6eaec5202ba32e35ffcaf6ead7b2c0949072426ca1694931139381184`). Check the accompanying manifest before overwriting edited files. This update contains only the Coming Soon template, its launch settings, and feature tests; the homepage, other pages, UI assets, routes, database schema, and subscriber records were not modified. The separate shared public header and footer are not included.

## Prototype match

- The page uses the prototype’s exact markup, embedded Space Grotesk fonts and logo, responsive tiles, SVG art, and interactive behavior. With the matching configured date, the HTML is byte-identical to the prototype body and head after excluding the prototype host’s own invisible Cloudflare injection.
- Full-page Chromium comparisons showed zero differing pixels at 320, 390, 768, and 1440 px, plus reduced-motion and no-JavaScript cases. Eight animation-frame comparisons, hover states, keyboard focus, link destinations, the countdown transition, and the no-date fallback also matched.
- The default is **5 January 2027 at 9:00 a.m. Dhaka time**. If your existing environment variable or saved Admin launch date differs, it takes precedence; set the launch date in Admin to the prototype’s date for the same countdown. The prototype doesn't show a signup form. The original subscriber API and existing subscriber data remain unchanged.

## Verification and staging

- Laravel feature tests: **13 passed / 799 assertions** in launch mode; **9 passed / 130 assertions** in normal mode, with four mounted-only tests skipped by design.
- Normal mode still serves the regular homepage at `/` and Coming Soon at `/coming-soon`. Launch mode serves Coming Soon at `/` and the unchanged homepage at `/home`.
- No migration or new frontend build is required solely for this patch on an existing complete checkout. In staging, clear Laravel's config and view caches through your usual release process and verify the intended URL and date. Nothing was pushed, published, or deployed.
