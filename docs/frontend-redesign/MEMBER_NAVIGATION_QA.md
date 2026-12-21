# PMwaypoint signed-in navigation: scope and verification

Baseline: `PMwaypoint-Static-Public-Section-Controls.zip`, SHA-256 `ef1d156785004e01c0745083cf3e1493dc8609856d7dff5fa5d0d167bdb9cacc`.

## What changed

- Normal signed-in Growth pages now use the existing member header, sidebar, and compact member footer, instead of a separate header without a sidebar. Only the page body keeps the Growth visual styles.
- This includes Challenge and Newsroom lists and readers, Community, Growth, saved items, My Learning, résumé flows, profile and settings, Plan & Usage, Help, and policies reached while signed in. Existing member layouts (including enabled-mode Insights) still use the same shell. The Insights list no longer adds a second main landmark.
- The sidebar includes the existing Explore dialog and its admin-managed labels/images. It keeps role-appropriate destinations and availability settings. Growth pages retain unified search. Desktop sidebar collapse/expand keeps the saved preference. Mobile opens a drawer; Escape dismisses the current layer and restores focus.
- My Profile highlights the owner menu on the real owner view. Other profiles or explicit guest/member previews retain the directory context. This uses the existing server-supplied owner flag, not a new permission rule.
- My Growth receives member shell data even when progressive Dashboard mode is enabled. The actual progressive feed still supplies its own identity without a duplicate shell query.
- The compact footer uses its existing saved links, policy notice, and visibility settings. Standalone launch/error/auth flows, file downloads and the uninterrupted timed exam retain their specialized presentation; ordinary authenticated pages aren't exempt. Legacy Insights availability and disabled-module gates are unchanged.

No deployment, data migration, generation, prompts, scheduled job, publishing behavior, or provider changes. Test sessions used a disposable local data set.

## Release verification

Client manifest SHA-256: `1077d16a79b84d1a9c8bbb9d342b76ead6513cfa856d61c09eb8e1ab3298119b`. This is the build used for browser QA, not a compiled file shipped in this source archive.

| Check | Result |
| --- | --- |
| Production client/SSR and TypeScript | Passed. |
| Focused Laravel navigation and member access | 21/21 passed, 667 assertions. |
| Laravel regression comparison | 121/137 passed versus 119/135 baseline. The two added Growth cases passed; the same 12 legacy failures, 3 legacy errors, and one skip remain. |
| JavaScript regression comparison | 1,122/1,507 passed versus 1,120/1,505 baseline. Both new owner-navigation cases passed; the same 385 older expectations fail. |
| Editorial routes and access | 32/32 real Chrome checks at 390 and 1440 px, including signed-in list/detail/alias and guest access cases. Baseline passed 18/32. All 42 sampled member content styling measurements matched; 9/12 guest screenshots identical, remaining 3 showed only 13–22 antialiasing pixels at one channel level. |
| Account, billing and résumé states | 34/34 phone/desktop supplemental checks passed (baseline 10/34), including résumé import/preview, notifications, and Growth under progressive dashboard mode. |
| My Profile / Edit Profile | 22 account checks passed, including real menu-to-editor navigation, selected My Profile entry, exactly one header/sidebar/footer/main, save and reload, correct guest redirect, and private text omitted from the guest response. |
| Mobile keyboard navigation | Confirmed on My Growth, My Learning, Saved Courses, and Saved Posts: focus enters the drawer, Escape closes only the top dialog layer, the original trigger regains focus, and navigation clears open drawers. |

[Desktop views](member-navigation-qa/member-desktop.webp) · [Phone views](member-navigation-qa/member-phone.webp). Captures show synthetic content only.

Legacy assertions are not silently treated as passing. These include earlier layout/content expectations, configuration and provider-fixture assumptions, and a pre-existing missing benchmark helper. The baseline comparison did not find a new failure name. No live providers, payments, emails, real records, or publishing schedules were exercised.

## Across the site

- 162 distinct ordinary signed-in route/state/viewport checks at 390, 768, 1024 and 1440 px. Every tested permitted page had one visible member header, one appropriate sidebar/drawer, one compact member footer and one main landmark. No page overflow or browser exceptions were observed. Two expected entitlement-denial outcomes retained navigation, without broadening access. See the [route-by-route case results](member-navigation-qa/member-route-checks.md).
- 50 guest route/viewport checks and 14 direct guest-to-private path checks passed. With like-for-like course records, 45 guest screenshot pairs were pixel-identical; the remaining pairs had tiny rasterization differences. Public views had no member navigation or member footer.
- 17 actual navigation and control interactions passed across phone and desktop, including sidebar destinations, account menu → My Profile, Explore modal and Escape/focus behavior, and the compact footer → Privacy policy. The matrix also includes 28 sidebar visibility and toggle checks.
- [Changed-file manifest](MEMBER_NAVIGATION_CHANGES.md). The archive inherits existing source and generated-route helpers from the baseline, and this release adds no compiled assets, runtime state, secrets, or personal test data.
