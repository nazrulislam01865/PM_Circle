# Compact administrator sign-in and transparent branding

Source: Archive 3(4).zip. Scope: administrator sign-in presentation and shared logo backgrounds only.

- `resources/js/components/home/v2/HomeHeader.tsx`: optional `brandOnly` mode renders the same header and brand, without the public navigation, search, guest actions or mobile menu. Default behavior is unchanged.
- `resources/js/pages/auth/admin-login.tsx`: uses the same auth shell, card, introductory typography, FormField, password wrapper, ActionButton and security/footer-note styling as member sign-in. Retains the existing `/admin/login` POST, errors, password reset after submission and password visibility control. Adds a processing guard. Does not render public promotions or footer.
- `resources/css/pm-admin.css`: removes unused standalone administrator-login styles; keeps the minimum viewport height and password control spacing.
- `resources/css/pm-branding.css`: removes white logo backing, padding and rounding overrides in dark footers/themes; makes branding image-picker previews transparent without changing the surrounding drop zone. Uploaded artwork is not altered. Dark lettering in a transparent logo may have low contrast on a dark footer; use artwork suitable for both surfaces.
- Updates three source regression test files for the new presentation contract.

Verification: 38 targeted Node source regression tests passed; both edited TSX files parsed with TypeScript without syntax diagnostics. Chromium representative-markup checks with actual project CSS and the supplied logo at 1600, 1440, 1024, 768, 390 and 320 px passed: no horizontal overflow, header and main rail aligned, card centered, single header brand, submit control at least 44 px high. Both footer variants and branding preview image had transparent computed backgrounds in light and dark themes. These are not a running Laravel application or a compiled frontend build. Dependencies were not installed in the provided archive; full typecheck, production build and live authentication were not run.

Deployment: preserve existing .env, database and storage; replace updated source and run `npm run types:check`, `npm run build`, `php artisan optimize:clear`. No migrations or backend changes required. Compiled public/build assets and the machine-specific public/storage symlink are not included in the ZIP. Keep the existing working storage link (or run `php artisan storage:link` only if missing). Existing logo and favicon settings are preserved.
