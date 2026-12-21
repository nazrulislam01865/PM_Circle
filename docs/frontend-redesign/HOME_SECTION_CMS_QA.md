# Homepage section editor: coverage and verification

**Admin → Homepage** edits the existing Growth homepage. With no saved settings, the release design is used. Saving applies to one section only. Concurrent, stale saves are refused. An unseeded installation can initialize its page on first save; opening the editor alone does not create a record.

| Section | Editable presentation | Actual data remains with |
|---|---|---|
| Homepage banner | Main copy, highlighted second line, actions, portrait/alt, static labels and fallback icons on the floating cards | Published challenge, article and public profile records |
| Activity counts | Labels and visibility | Original count queries |
| Daily Challenge | Intro, CTA labels, fallback artwork, practice-side card, step copy and icons | Scenario publishing, dates, summaries and covers |
| News & Insights | Heading, intro, destination, preview fallback/alt, empty copy and secondary-story icons | Newsroom publication, article bodies and covers. Published non-generic cover wins |
| AI Resume Builder | Intro, list, links, media, example card/icon, explanatory labels | Real résumé workflow |
| AI Interview Prep | Intro, list, link, media and coaching example/icon | Interview and scoring flows |
| Courses | Heading, limits, actions and labels, card icons, supporting copy | Course availability, fees, access, lesson counts and course covers |
| Grow together intro | Heading, copy, destination and label | Community |
| Community feed | Banner/alt, preview limit and empty message | Published public posts and reactions |
| Member avatars | Visibility and optional eligible featured profiles | Public profile images and member privacy |
| Everyday habit | Heading, intro, repeatable steps and uploaded icons | Editorial content only |
| Exam Simulator | Main heading/card/artwork, CTA, offer copy/icon and card list/media | Live promotion, prices, examination and eligibility |
| Community events | Intro, actions, limit and empty message | Published events |
| Final invitation | Heading, description, labels and actions | Existing signup and pricing destinations |

Explore destinations are edited once at **Admin → Public pages → Explore menu**, not in a duplicate Homepage form. Navigation, footer and rewards retain their own editors. Archived slider, skills, obsolete AI grid and workflow controls are not shown. Historical values are not deleted. Enabled flags, legacy first-slide overrides, active selectors and migrated custom Newsroom settings are retained.

## QA
- Homepage feature suite: **7 tests, 152 assertions**. Included all fourteen section saves, first-save creation, optimistic locking, archive preservation, unauthorized writes/uploads, input validation, safe destinations, News preview publication props, PNG icon save/remove, and rejection of SVG.
- Chromium, isolated database: the administrator uploaded/previewed a PNG inside a habit row, saved the section, then separately changed the News heading and preview image. Public readers at **390px and 1280px** displayed both changed headings and a successfully decoded icon. Removing the icon restored the default glyph without changing the other section. No horizontal overflow or uncaught JavaScript errors during those flows.
- Independent before/after body comparison using identical fixture data: **12 visible homepage sections at each of 390px and 1280px** had identical screenshots, text and bounds without editorial overrides. This is not a claim about unseeded conditional content or the entire admin interface.
- Existing focused comparison: the inherited search-source assertion still expects the earlier search UI. The homepage-cache test references a guard script absent in both compared archives. Neither is counted as a new pass.
- The site's public disk must be served at its configured URL (standard Laravel local disk: `php artisan storage:link`). Tests used only disposable local records and storage, not production.
