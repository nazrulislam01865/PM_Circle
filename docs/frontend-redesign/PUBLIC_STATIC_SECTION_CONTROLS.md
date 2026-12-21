# Public static content controls

The working base is `PMwaypoint-Mobile-Prototype-Central-Styling.zip` (SHA-256 `532d5d360759392c2b92c0300df95e0c8737b28cadb67531a2d5712ce905613b`), plus the independently verified white **AI at PMwaypoint** page background. This is not a replacement of page designs or a move onto the earlier CMS archive. The earlier CMS work was used as an implementation reference, preserving the current consumer versions.

## Where to edit

| Public surface | Admin location and editable static content |
| --- | --- |
| Homepage | **Homepage control**. Separate live section tabs. Copy, headings, CTAs, images, illustrations, landing artwork and applicable card icons are saved per section. The News & Insights fallback image is only used when there is no published cover. |
| Explore popup | **Public page content → Explore popup**. One shared editor for header Explore, the home hero action and mobile More. Dialog title, button labels, descriptions and each of the twelve menu icons can be edited. Destinations are fixed to their real application routes; feature visibility and sign-in gates still apply. |
| Daily Challenge | **Public page content → Daily Challenge page**. Static banner, featured fallback, practice, week, progress, library, filters, reader, response and discussion presentation. The existing challenge records, released questions and authored/generated cover take priority and stay separate. |
| Newsroom and Insights | **Public page content → Newsroom page / Insights page**. Separate list, filter, editorial, reader, related/discussion supporting copy and applicable images/icons. Actual articles, sources, publication state and covers stay with their original modules. |
| Courses and Who Is It For | **Learning → Browse Courses control** for catalog labels, section copy, fallback media, control/empty-state text and the course audience section heading. **Course library** owns the actual course cover, description, audience and lessons. Private learning data is not CMS content. |
| Events | **Community events → Event page settings**. Event catalogue presentation and sponsor artwork. Existing event content, schedules, eligibility and registration stay in the event module. |
| Exam simulators | **Public page content → Exam simulator catalogue / Simulator previews** for the catalogue cards, static reviews, filters and inactive module preview copy. **PMP public page** retains its own sections and sample configuration. Actual exam questions and permission rules stay in the simulator. |
| AI at PMwaypoint | **Public page content → AI at PMwaypoint**. White page canvas. Edit hero, philosophy, journey, capabilities, experiences, trust and CTA, with approved raster icons and artwork. The live feature links and site actions still go through their original permissions. |
| AI Resume Builder | **Public page content → Public AI Resume Builder**. The public entry and information page have distinct editable sections and media. Signed-in drafts, native résumé templates, editing and entitlement data are never exposed in these public section settings. |
| About, Discover PM, Community, Members and Search | Corresponding **Public page content** editors. Edit static headings, filters, empty states, guide copy, artwork and copy on public reader areas. Discussions, profiles, user data, search index and real records are unchanged. |
| Compare Plans | **Public page content → Compare Plans**. Separate title, plan card copy, comparison labels and footer-link text for the current Growth comparison; existing detailed comparison controls retained. The plan catalog, prices, entitlements, order creation and billing stay in Membership. |
| Policies and Help | **Public page content** entries for Policy Centre, Cookies & local data, Payment & access, Refund Policy, Help & Complaints, and Help guide content. Terms/Privacy bodies remain published versions in the existing **Legal** editor; their shared presentation is under Policy Centre. Real help and payment flows remain intact. |
| Coming Soon | **Coming soon** for its existing launch date and private signup list. **Coming Soon page sections** for copy, illustration, tiles, icons and footer. The saved date still drives the same countdown, with a single indexed content read. |
| Shared chrome | Existing **Site branding**, **Navigation control**, **Footer control**, and **Page visibility** remain authoritative. These separate settings are not duplicated in page editors. |

## Safe media and legacy values

Choose a PNG, JPEG or WebP file using an image/icon upload control. The editor validates approved storage paths and supported raster formats. SVG, HTML and arbitrary external asset URLs are not accepted by these generic upload controls. Where an existing module requires an aspect ratio, its uploader still enforces it. After upload, save the section; clearing an optional image/icon restores the previous default. Alt text fields are available on content illustrations where applicable; decorative icons do not change a control’s accessible label.

Obsolete controls are no longer displayed. Previously saved values that are no longer used are not used as an excuse to delete records, uploads, or rollback data. Unrelated public/private pages keep their existing profile, authentication, checkout and account actions.

## Generation exclusion

The user requested **no changes to Daily Challenge, Insights or Newsroom generation**. Generation code, prompt/provider settings, jobs, publishing rules, queue configuration and schedules remain as supplied by the baseline. This pass adds only the static page content connections and access-controlled editor links. The final QA did not run generation or contact a live AI provider.

See [verification](PUBLIC_STATIC_SECTION_CONTROLS_QA.md) and [exact changed paths](PUBLIC_STATIC_SECTION_CONTROLS_CHANGES.md).
