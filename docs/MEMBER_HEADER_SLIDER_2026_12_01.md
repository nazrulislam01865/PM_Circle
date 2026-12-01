# Member header slider — 1 December 2026

## Scope and implementation
- The existing shared `MemberCompactHeader` supplies the welcome message and a reusable `MemberHeaderSlider` to the optional center slot of `CompactWorkspaceHeader`. Admin and guest header markup and controls remain unchanged. The active timed exam retains its distraction-free header.
- The supplied reference shows four numbered slides, a pause control, and the profile reminder. The accessible published prototype did not expose slides 1–3 or rotation timing; the implementation therefore uses existing course catalog, simulator catalog, and daily challenge destinations as the first three announcements, with a six-second rotation. Slide 4 uses the existing member completion value and never issues or changes a reward. These are navigation reminders, not a personalized course recommendation engine.
- Inertia links use existing routes and authorization. No new requests, database queries, backend changes, configuration tables, dependencies, or migrations are required.
- Uses the existing design tokens (Inter, colors, spacing, borders, and controls). The desktop layout keeps the existing header height; the small-screen layout uses an additional announcement row with the same shared sticky offset and preserves the drawer logo height. Automatic rotation pauses on hover, keyboard focus, explicit pause, background tabs, and reduced-motion preference. Timers and listeners are cleaned up on unmount.

## Files
- `resources/js/components/dashboard/MemberHeaderSlider.tsx` (new): announcements, controls, local rotation, and accessible interaction.
- `resources/js/components/dashboard/MemberCompactHeader.tsx`: welcome and reusable carousel integration.
- `resources/js/components/pm/CompactWorkspaceHeader.tsx`: optional center slot, no change when unused.
- `resources/js/components/pm/SiteHeader.tsx`: explicit exclusion in timed exam header.
- `resources/css/pm-design-tokens.css`: shared base header height alias and carousel dimensions.
- `resources/css/pm-member-sidebar-restore.css`: scoped layout and carousel styling.
- `tests/Regression/memberHeaderSlider.test.mjs` (new): source contracts.

## Verification and limitations
- 21/21 targeted Node source regression checks passed (new slider, shared member header, branding/admin, guest header, and header labels).
- All four changed/new TSX files passed TypeScript transpilation syntax diagnostics (not a full type check).
- 96/96 Chromium static layout fixture checks passed, using the existing built project CSS plus the new scoped rules, at 320, 390, 540, 768, 880, 960, 1024, 1180, 1280, 1440, 1600 and 2048px for all four announcements in both sidebar states. The fixture checks viewport overflow, header containment, link and carousel controls, and overlap with account actions. It uses placeholder header icons and is not a running Laravel/Inertia application.
- A separate existing sidebar persistence suite passed 3/4 checks with Node's TypeScript stripping enabled; the failing legacy premium-access source assertion and the asserted sidebar source both match the input ZIP byte-for-byte. No unrelated code has been changed.
- A production build and full TypeScript check could not run: the upload has no `node_modules` or Composer vendor files, the npm cache is incomplete, the environment cannot fetch the missing dependencies, and installed Node 22.16.0 is below Vite Plus's supported version. The local fixture module navigation was blocked by the browser environment, so real timer/interaction integration was not verified in a running application. The static regression checks confirm the relevant source contracts only. Existing `public/build` is retained unchanged and must be regenerated before deployment. No live deployment was attempted.

## Deployment
Use a supported Node version (22.18+ on Node 22, or a compatible Node 24 version), install the project's locked dependencies, and run `npm ci`, `npm run types:check`, and `npm run build` from the project root. Ensure Composer dependencies are installed for Laravel Wayfinder generation. Deploy source and newly generated `public/build` together using the existing release workflow; verify the member header, navigation, mobile layout and active exams before production rollout. No migration or data update is needed for this change.

## Transition and design correction (revision 2)
- Replaces instantaneous copy replacement with a 420ms vertical enter/exit animation using centralized duration and easing tokens. The slider frame, numbered navigation, pause button and account actions stay stationary. Outgoing copy is inert, has no live link and is removed on animation completion. Reduced-motion preferences disable the animation and clear outgoing copy.
- Applies the supplied guideline's semantic Inter typography roles: 14px labels/controls, 16px normal desktop body copy, 14px compact supporting copy, 650-weight action labels, shared pale background/border/ink/primary colors, control radius and touch height. Responsive copy wraps according to available slider width rather than just viewport width. No changes to the destinations, original rotation interval, surrounding header or backend.
- The prototype URL was reopened but its rendered source did not expose the animation implementation. The vertical direction, easing and duration are implementation decisions, not verified exact prototype values.
- Revision 2 verification: 22/22 targeted Node source checks; no TypeScript transpilation syntax diagnostics; 136/136 Chromium layout checks across 17 viewport widths (320–2048px), four slides and both sidebar states. A browser fixture with the actual transpiled React slider and the existing bundled React runtime (stubbed Inertia link, branding and surrounding account actions) also passed enter/exit animation, outgoing content cleanup, profile state updates, pause/resume, wraparound, reduced motion and timed-exam exclusion; no page errors. This is not a full Laravel/Inertia integration test or production build. The original dependency/build limitation remains; regenerate public/build before deploying.
