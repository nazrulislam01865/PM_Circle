# PMwaypoint — December 28 issue-list release

## Baseline and scope

This package is based on the submitted `Archive 3(6).zip` (SHA-256 `8791452638097c3c083b31774a71c4ed7fbf0bb6e77be7e15ed7c50799eaba19`) and the six-page `Untitled document(2).docx`. All eight screenshot references were examined. No older application source was merged over the submission.

| Issue | Implemented behavior |
|---|---|
| Reaction icon clipped on hover | The scrollable picker keeps the extra top and side space required by the lifted reaction and its focus/selected outline. Seven reactions, separate Clap and the roster retain their original functionality. |
| Right sidebar height changes when syllabus expands | Course reader grid columns align to their natural height; opening and closing syllabus groups does not stretch the feedback/sidebar cards. |
| Unneeded course page options | Removed the redundant More learning tools disclosure and its four inline links from the course catalogue. Guided course finder, Learning paths, Practice & quiz and Exam simulators remain available through their existing destinations. |
| Only me / edit composer | Added Only me to audience selection. Published private cards appear in the owner's My Posts and Private Posts, not shared feeds or public profiles. The existing rich creation composer is reused for editing with preserved author identity, current audience, attachment, and poll choices/votes. Existing title/topic remain editable. Direct URLs, API, media, saved listings and moderation projections enforce audience on the server; owner-only responses are not publicly cached. Moving a formerly public attachment to Only me revokes its old origin URL and cleans derivatives. Already downloaded copies cannot be recalled. |
| Sign out styling | Member account Sign out uses the theme's danger color and matching outline, preserving keyboard focus and existing POST/logout. |
| Course administration | All Courses and Course library share one complete, searchable, paginated inventory of library courses and AI authoring drafts, deduplicated by linked ID. Both preserve manual add, import/settings, AI workspace, review and analytics. Row actions appear directly, according to permissions. Archive removes the course from public catalogue and blocks new enrollment; existing eligible enrolled members keep their records and access. Enrolled courses cannot be deleted or moved to an inaccessible draft by forging a direct request. Existing AI review/publish workflow remains required. Catalogue counts are grouped across the visible page rather than loading each course's complete learner history. |

## Upgrade

One new additive migration: `database/migrations/2026_12_28_110000_add_course_archive_dates.php`. It adds nullable archive dates to the existing course and AI draft records; retained release history identifies earlier archived AI courses. No existing course, enrollment or financial record is deleted by the migration. Existing membership entitlements continue to govern learner access.

- Merge the release into the current checkout; compare changes first if there is newer work. Preserve the actual `.env`, existing application key, database, provider settings, uploaded media/storage, and production secrets. The ZIP contains source and built client/SSR assets, not dependency folders or a real `.env`.
- Run `composer install` using the locked dependencies if needed. The tested runtime was PHP 8.4.27 / Node 24.24.0.
- Back up the target database before deployment. Review pending migrations, then run `php artisan migrate` locally (or `php artisan migrate --force` on an approved release after backup). Do not run migrate:fresh or reseed production.
- Run `php artisan optimize:clear` and restart the long-running queue and SSR workers using the established deployment process.
- If rebuilding rather than using the delivered matching assets, use `npm ci` then `npm run build:ssr` in the target profile. Existing /home launch mount and /home/pmwayadmin remain unchanged. Both final build artifacts in this package were generated with APP_URL origin `https://pmwaypoint.com` and `COMING_SOON_ENABLED=true`.
- On phone and desktop, verify owner-only posts with two synthetic members, then archive an enrolled test course and verify the existing learner still has access while a new member cannot enroll. Do not perform these validation mutations on real production records.

The submission omitted the repository's build support scripts, credential-free environment example, and empty storage directory markers. These missing support files were restored from the previously delivered verified project; package.json, package-lock.json and vite.config.ts match byte-for-byte. The original Laravel public entry point and assets were retained.

## QA

Evidence is in `docs/qa/issue-list-dec28/`. No live requests to AI models, no external charges, no production database updates or deployment. Results of matched tests use the supplied archive with the same missing support restored on baseline and release. Inherited failures are not represented as a fully green test suite or launch sign-off.

### Verified final results

- Full Laravel: 1,206 / 1,258 passing, 27,500 assertions. The 42 failures, four errors and six skips are the same identities as the normalized input (1,198 / 1,250). No new failures/errors.
- Full JavaScript: 1,204 / 1,606 passing, 402 inherited failures vs 403 on the normalized input (1,201 / 1,604); no new failures, one prior course-deletion test resolved.
- TypeScript and the repository's client plus SSR production build wrapper completed successfully.
- Actual compiled Laravel browser checks: 149 / 149 at 390 and 1440 pixels. No uncaught browser errors or unexpected HTTP errors. 40 UI checks, 64 privacy/editor checks, 45 admin catalogue checks. Independent Chromium/WebKit checks at 390 and 1280 pixels passed.
- Four controlled PostgreSQL 17.12 enrolment/archive/delete interleavings passed; the waiting transaction was verified at the native database lock. Existing eligible learners retained archived access; guests and unenrolled members could not read/enroll.
- Exact client manifest SHA-256: `7122173a942e9f8058206b08db6634c6b4e90948c6813d22c69f3313454e8f77`
- Exact SSR manifest SHA-256: `25662117c2690736ab3e12a6744a254f5f4985bb17e94715ef3f4363435b666d`
- The browser QA used fresh local SQLite plus synthetic accounts. Native PostgreSQL locking was separately tested. The user's actual devices, live environment, provider credentials and production data were not tested or changed.
