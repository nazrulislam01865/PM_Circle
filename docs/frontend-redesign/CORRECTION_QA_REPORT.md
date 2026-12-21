# COR-01–COR-08 correction QA report

Date: 2026-12-21. Branch: `main`, base commit `bd1ccf2`. Current working tree contained unrelated uncommitted edits, preserved during this pass.

| Finding | Status | Evidence and limit |
| --- | --- | --- |
| COR-01 | Partially passed | Shared `PostEngagementActions` now passes the single reaction roster/count control into `ReactionPicker` directly after Like and before Clap; the per-type Like count is hidden on these cards. State and roster handlers remain. Browser interaction was not verified. |
| COR-02 | Partially passed | Published Home course data already selects `cover_path`, serializes `coverUrl`, and renders it via `CourseCoverImage`. This pass did not change the media path. Live media availability and visual display were not verified. |
| COR-03 | Partially passed | Scoped public Growth container now matches Home’s `--pmw-content-max` (1280px) and 72px/32px responsive gutters. The earlier 90% root rail was too wide in the supplied screenshots. Scenario payload already selects `cover_image_path`; `ScenarioImage` tries published media and endpoint recovery. Rendered alignment and cover availability were not verified. |
| COR-04 | Partially passed | The corrected root rail also applies to `/newsroom` and `/community`. Published article `cover` already flows from `NewsletterController` to `StoryArt` with an error fallback. Rendered alignment and real cover availability were not verified. |
| COR-05 | Passed | Exact requested sentence removed from `ExploreAi.tsx`; source search found no remaining occurrence there. |
| COR-06 | Partially passed | Featured, waypoint, and demo result cards use the existing white card surface; AI page width now uses Home’s 1280px maximum and responsive gutters; hero/motif outlines were removed. Rendered responsive check pending. |
| COR-07 | Passed | AI overview resources disclosure and its content removed only from `ExploreAi.tsx`. |
| COR-08 | Partially passed | Composer opener uses a 44px Send icon button with accessible name and title. Existing dialog form and submission retained; keyboard and posting behavior not browser verified. |

## Changed files

- Public container: `resources/css/pm-public-layout-consistency.css`.
- Post actions: `resources/js/components/community/PostEngagementActions.tsx`, `resources/css/pm-post-reactions.css`, `resources/css/pm-unified-engagement.css`.
- AI overview: `resources/js/pages/public/ExploreAi.tsx`, `resources/css/pm-ai-overview.css`.
- Community composer: `resources/js/components/community/growth/GrowthCompose.tsx`, `resources/css/pm-growth-community.css`.
- Documentation: this report and `PAGE_COVERAGE_MATRIX.md`.

## Verification

- `npm run types:check`: passed.
- `npm run build`: passed, with unresolved static asset warnings for existing URLs and a chunk-size warning. The prior missing homepage JSON build blocker did not recur.
- Focused Node regression selection: 9 passed, 3 failed; old static expectations include the former reaction summary placement and unrelated header expectations.
- `php tests/Regression/PostReactionRosterStaticCheck.php`: failed on a read-only throttled endpoint static assertion; no route changed in this pass.
- `git diff --check`: failed on pre-existing trailing spaces in `PROJECT_AUDIT.md` and existing header lines of `PAGE_COVERAGE_MATRIX.md`; these historical lines were preserved.
- No live browser viewport checks were completed. Screenshots supplied by the user were reviewed as findings, but do not verify the modified app. No guest/member post submission, reaction, image response, filter, navigation, or admin rendering was exercised.

- Follow-up for COR-01: `npm run types:check` passed after moving the roster control between Like and Clap. `node --test tests/Regression/mobileSharedComponentConsistency.test.mjs` reported 3 passes and 2 failures, including a static assertion for the former count placement. No browser check was completed for the follow-up.

- Width follow-up: the supplied screenshots show the previous narrow Growth and AI layouts. An attempted local browser visit to `http://127.0.0.1:8000/daily-challenge` returned 404. Starting an isolated Laravel preview on port 8001 failed with “Operation not permitted,” so updated desktop/mobile visual geometry remains unverified.

- Width follow-up build: `npm run build` passed after the scoped CSS changes. `git diff --check -- resources/css/pm-public-layout-consistency.css resources/css/pm-ai-overview.css` passed.

## Remaining issues

COR-01, COR-02, COR-03, COR-04, COR-06 and COR-08 require rendered and functional verification at 390px and 1280px, with 320px and 768px checks for overflow and breakpoints. Course, challenge, and article records with valid media and absent media both need runtime checks. Image warnings from the build may indicate unavailable static fallback assets. Admin layouts and unrelated modules were not edited for this correction pass. No deployment or push occurred.

## Screenshot recheck after width feedback

The supplied 7:07–7:08 screenshots show the previous 90% rail made Daily Challenge and News & Insights wider than Home: their content began near the viewport edge while Home content aligned with its 1280px header rail. The CSS now uses the exact Home maximum and gutters. This is screenshot and code comparison; a new rendered browser capture remains unavailable in this environment.

- Final width-rule recheck: `npm run build` passed; scoped CSS `git diff --check` passed. Live rendering is still unverified.

## Community dashboard post-card follow-up

The supplied 9:11 PM screenshot shows the Experience chip and body text starting at the card edge. In `PostCard.tsx`, the chip is now omitted only for the Community-style dashboard feed when the display format is Experience; other format labels and user tags remain. `pm-community-consistency.css` now aligns the desktop body to the author name and retains full-width text at 520px and below. `node --test tests/Regression/communityCardAppearance.test.mjs`: 2 passed. Scoped `git diff --check`: passed. `npm run types:check`: passed. No live browser visual check was available.

## Community card and offer-bar follow-up

The supplied 9:42–9:43 screenshots show format chips remaining in both feed implementations. Public `/community` renders `GrowthPost`, while the member dashboard renders `PostCard`; this split caused the earlier dashboard-only chip removal to miss public posts. The public Growth CSS also resets button borders/backgrounds, which explains the plain poll choices. Both feed components now omit format chips while keeping authored tags and the existing poll/vote behavior. Public card padding, title/body alignment, and poll option styling are scoped to `/community`; at 520px and below the text uses full card width. The offer bar now resolves to `--pmw-primary` rather than ink. `npm run types:check`, `npm run build`, the two focused `communityCardAppearance` checks, and scoped `git diff --check` passed. The build emitted existing unresolved image URL and chunk size warnings. Local `127.0.0.1:8000` was unreachable, so post-change browser rendering and guest/member interaction remain unverified.
