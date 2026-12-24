# PMwaypoint – owner profile, Plan & usage, and photo controls
Release based on PMwaypoint-Full-White-No-Owner-Dropdown.zip; previous white-background changes retained. Supersedes the owner-preview-only release.

## Root causes
- The screenshot showed local /home/members/{id} and production /home/settings/profile?view=owner, not the same component. ProfileController previously redirected only when MemberProfileAccess and PageVisibility allowed a public directory route. That made the owner's own profile depend on public directory state. Exact production policy values were not inspected.
- Plan & usage linked to /membership, which intentionally renders the membership comparison/chooser. The correct existing owner AI usage view is /membership?view=usage.
- Basic information had generic Upload/Replace/Remove actions; missing local images showed a broken image/alt text rather than a fallback.

## Fixes
- Authenticated, eligible members now render the shared redesigned members/Show component directly from the private profile overview entry, including bare /settings/profile, ?view=owner and ?tab=overview. All four owner tabs use private profile_tab query navigation. The owner identity is taken from the authenticated session, not request IDs or preview query parameters. A missing profile row renders an empty private projection, not a new database row. The existing member, profile entitlement, onboarding and configured verification protections remain.
- Guest and other-member profiles continue to use the original public members/{member} route and privacy checks. The owner is not made public; disabled directory/public profile routes remain disabled. The owner workspace is non-cacheable and not indexable. Directory-dependent suggestions and network data are not surfaced when that directory is disabled. Edit, imports, privacy, and onboarding remain in the existing settings implementation; no changes to stored privacy choices.
- Plan & usage menu and explicitly labelled links open the existing AI usage screen. Compare plans remains separate; no plan, credits, payment or entitlement logic changed.
- Clear separate upload/change/remove controls retain JPG/PNG/WebP, 5 MB limit, crop dialog, per-photo endpoints and removal confirmation. Unavailable photos use initials or default cover treatment.
- No schema migration or production configuration change is required for these three changes. Earlier migrations bundled in the project are unchanged.

## Verification evidence and limits
- Six parallel GPT-6.2 Astra High review tracks examined owner security, routes and tests, plan navigation, photo controls, build, and browser fixture.
- Chromium component fixture: 42/42 checks at 390 and 1440 pixels (file picker, invalid file rejection, real crop dialog and intercepted correctly targeted upload, remove confirmation/cancellation, image fallbacks, owner/private tab links, other-member view-only links, zero uncaught exceptions). 26/26 React rendering checks. These tests use synthetic data; not authenticated live Laravel, database-backed upload persistence, or production QA.
- Focused Node comparison: previous 11 pass / 5 fail; candidate 12 pass / 5 fail, same failure identities. Updated owner navigation suite 3/3. Two other legacy profile-editor static expectations were independently confirmed inherited in unchanged components.
- TypeScript check and both client and SSR builds passed. The cloud has no PHP CLI/Composer runtime; Wayfinder generation was skipped only in a temporary build config using unchanged bundled generated routes/actions. The production vite.config.ts remains unchanged; no temporary config or node_modules shipped. Re-run normal npm run build:ssr in your configured Mac environment before deploying. Client manifest dependencies verified; SSR app bundle included.
- Seven changed PHP application/test files passed independent PHP 8.4 AST syntax parsing; this was not native PHP lint. Laravel feature tests were updated for owner identity isolation, public directory disabled, tabs, new empty profile no writes, settings edit/privacy, and existing data/reward checks. They were not run here because the PHP/Laravel runtime was unavailable. Run them locally before release:
  php artisan test --filter=GrowthProfileTest
  php artisan test --filter=ProfileEditorPrototypeTest
  php artisan test --filter=ProfileInlineEditTest
  php artisan test --filter=ProfileCompletionRewardTest
- Nothing was deployed. Keep your actual production .env, database and storage unchanged. Use the previously delivered root deployment guide, substituting this full ZIP filename, and rebuild both public/build and bootstrap/ssr from the same reviewed Git commit. Verify the member owner page, private profile protections, AI usage data and real profile/cover upload persistence on staging.

## Daily Challenge presentation additions
- Signed-in featured/empty card: the common neutral-card surface had replaced the intended primary fill, leaving white heading/tag and pale description on white. A member-scoped selector restores primary-fill and on-fill tokens and preserves the mint action, shared border/radius, and white outer workspace.
- The detail reader applied the public reader's max-width and 36/24/16px padding inside a member shell that already owns its responsive gutter. The member-only reader fills the existing rail without a second horizontal inset or top padding. Public/guest and admin styling is not changed.
- Two additional static contracts passed; with the three owner/navigation tests, 5/5 targeted checks pass.
- Independent Chromium stylesheet fixture: 40/40 checks, 320/390/768/1100/1440 widths in light/dark; restored contrast, member reader rail, guest insets unchanged. Both the final client and SSR builds passed and 404 client manifest entries were checked; compiled CSS contains both scoped selectors.
- Independent final compiled-CSS Chromium fixture: 24/24 combinations comparing baseline and candidate, member/guest, light/dark, featured/empty, 390/768/1440. Text-to-fill contrast was 7.38:1 light and 6.08:1 dark; reader aligned exactly with breadcrumb at both edges, width 326→358, 672→720 and 1062→1134 CSS pixels. Guest computed colors and geometry remained unchanged, and no horizontal overflow was observed. The browser evidence is synthetic, not a live Laravel route or production check.
