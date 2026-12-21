# PMwaypoint fully merged project

This is one source ZIP. It starts with the delivered PMwaypoint Design Merge, includes its complete non-homepage screen update, then adds the verified standalone Coming Soon prototype and the shared homepage header/footer on ordinary guest content pages.

## What's included

- The original regular homepage and default member landing are preserved.
- Coming Soon uses the exact prototype design, embedded logo/fonts, original animations, and countdown logic. The countdown is linked to the saved date in **Admin → Coming Soon**. With no saved override, the default is **5 January 2027, 9:00 AM Asia/Dhaka**. Existing admin or environment overrides keep precedence.
- The shared header/footer now uses the actual Home components and stored footer content on the normal guest content layouts. Auth, member/admin workspaces, live exams, error/recovery pages and the standalone Coming Soon page are not rewrapped. Public page bodies were not replaced by the header/footer work.
- Standalone Insights keeps its previous page layout; the redesigned combined News & Insights experience is the Newsroom. Its regular guest header/footer is shared like other content pages.
- No files from an unrelated earlier variant were merged. Neither source, old ZIP, live service, nor production records were changed.

## Staging checklist

1. Unzip into a clean staging copy. This is source only: keep your approved environment, uploaded media and persistent storage, and install dependencies from the included lockfiles.
2. If starting from the original main ZIP rather than from a staging database that already received the earlier Design Merge, review the five existing Design Merge migrations, take a backup, and apply the migration plan on staging first. The Coming Soon and shared header/footer updates introduce no additional migrations.
3. Run the normal production asset build (`npm run build`) and refresh Laravel configuration and the view cache through the usual release process. If launch mode is enabled, the root serves Coming Soon and the normal homepage is at `/home`. If launch mode is disabled the normal homepage remains at `/`; the launch preview is `/coming-soon`.
4. Confirm the saved Admin date, launch mode, menu visibility and CMS footer in staging. Do not revert to code that ignores private/anonymous content rules once such records exist. Do not import or overwrite production databases for this test.

See the included Design Merge and Coming Soon QA documents for the earlier feature-specific checks and privacy-aware rollback guidance. These are local/staging checks; there has been no production deployment or live provider test.

## Integrated verification

- Production build (including the Phase 4 homepage stylesheet) passed with the supplied lockfiles. The generated homepage CSS is present in the build manifest.
- Laravel combined check: **15 passing tests and 945 assertions** in launch mode. In normal mode **11 applicable tests passed with 276 assertions**; the 4 launch-only cases were skipped as intended.
- React rendering tests: **4/4 passed** for both route mounts, actual shared component usage, active section, one footer, CMS and module availability, and dedicated member/auth layouts.
- The complete route lists match the Design Merge: **607** normal-mode and **608** launch-mode routes, unchanged. The earlier separate Coming Soon checks verified 14 reference comparison cases and connected Admin date updates; those verified launch files are included without modification.
- Some earlier broad checks assert the old designs or fail in the baseline. This is a staging handoff, not a production rollout.

## Targeted corrections

December 21, 2026 · Compared with the nine review screenshots on the current working tree.

- Removed hover underlines on the affected public surfaces. Replaced the hardcoded header wordmark with project branding, removed the role chip and restored the configured footer brand. Chrome displayed the bundled logo locally. The uploaded file was unavailable.
- Home uses each article's cover URL. The local covers failed to load, so the existing newsletter fallback rendered. Replaced static sample courses with published catalogue data and course covers. Linked Exam Simulator to /simulators. Local module visibility hides Courses and Exams. Isolated React renders at both root and /home verified custom logo, course cover, course URL, simulator URL and hidden states without changing settings.
- Unified post reactions and restored the hover picker. Guest Chrome showed Like, Clap, comments, Save and Share. Save and Share use icons at 320 px. Choosing Love on Community opened the join dialog. Daily Challenge, Home and Community pickers displayed one row at every tested width.
- Removed the extra closing CTA width limit. CTA and adjacent Home bands measured 1280, 358 and 288 px. Both readers matched the listing wrappers at 1280, 390 and 320 px including gutters.
- Guest Chrome on /home, Daily Challenge, Newsroom, Community and both readers returned HTTP 200 at 1680, 390 and 320 px with no horizontal overflow or page exceptions. Sampled hovered links had no underline. No signed-in browser session or live member write was exercised.
- Production build, TypeScript and git diff --check passed. GrowthConversations, GrowthChallengePrivacy, HomeRedesign, HomeNavigation and HomepageOptimization passed (19 tests, 431 assertions). Node publicChromeRender, publicHomepageV2 and scenarioListReactionsAndShare passed 13 of 15. Two publicHomepageV2 source assertions expect an older PublicLayout header invocation and HomeSearch router.get implementation. Neither file changed during this correction pass.

### Home course restoration

The Home section now shows up to three published cards even when the Courses module is closed. In that state the preview omits slugs, links and lesson content. Chrome showed Risk Management in Projects, Project Planning & Scheduling and PMP Exam Simulator Introduction in catalogue order. All three thumbnail images decoded at 1680, 390 and 320 px with no horizontal overflow. The desktop screenshot matched the three-card reference layout. HomepageOptimization, ModuleControl and HomeRedesign passed (16 tests, 784 assertions), including exclusion of drafts and private content. TypeScript, production build and diff checks passed.

### Home course card reference follow-up

Compared the updated section with the supplied course screenshot. The three desktop cards measured 412 × 518 CSS pixels with 362 × 241 artwork. Published data and preview labels differ from the sample because learning access is closed locally. All four preview dialogs opened and closed with Escape at 1407, 390 and 320 px without page overflow. TypeScript and the production build passed.

### Courses enabled and linked

Enabled the local Courses module for both audiences and confirmed other module settings were unchanged. Guest Chrome verified the four labels and actual destination headings at 1407, 390 and 320 px without dialogs. The smallest width passed on a separate run after a server timeout. No enrollment was submitted. HomepageOptimization, ModuleControl and HomeRedesign passed (16 tests, 784 assertions). Production build, TypeScript and diff checks passed.

### Public Daily Challenge cards

Desktop cards measured 388 px with a 338 × 211 cover and full-width status strip. Height follows the actual title and summary. The public grid leaves discussion controls on the detail page. Chrome confirmed no overlay or cover movement on hover or focus and verified the guest bookmark prompt at 1440, 768, 390 and 320 px. No page overflow. Only the authenticated author of a top-level answer sees completion and any permitted score. Points retain the recorded scale. Guest, other member and author privacy checks passed, including zero. Of 18 released local challenges, 16 lack an assigned cover and the other two lack both public and private files. Exact-file delivery was tested using isolated storage. PHP passed 8 tests with 166 assertions. Node passed 11 tests after updating the cover route test to follow the route group. Production build, TypeScript and diff checks passed.
