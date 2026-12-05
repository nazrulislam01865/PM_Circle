# Admin tab navigation and public-content audit

## Scope
- Shared icon labels for admin tabs that were missing icons; keep existing icon-bearing course, lesson and moderation tabs intact.
- PublicPageEditor now uses the existing underline tab pattern for all six supported pages. Trend report editing uses the same pattern. Legal documents use active icon tabs, with the public preview kept as a separate action.
- No route, database, business logic, visibility or public-page content changes. Sidebar menus, wizard steps and ordinary action buttons are not converted into tabs.

## Public content coverage (source inspection)

| Public route | Admin control | Coverage |
| --- | --- | --- |
| `/` | `/admin/homepage` | Section-level content and visibility; dynamic data uses its owning modules. |
| `/about` | `/admin/public-pages/about` | Banner, intro, features and company information. |
| `/pm-trends`, `/pm-trends/{slug}` | `/admin/public-pages/trends`, `/admin/trend-reports` | Page copy and report records. |
| `/pricing` | `/admin/public-pages/compare-plans`, `/admin/membership-validity` | Display copy; actual billing and entitlement data remains owned by existing plan services. |
| `/refund-policy` | `/admin/public-pages/refund-policy` | Section-level editable content. |
| `/explore-ai` | `/admin/public-pages/explore-ai` | Editable hero, stats, feature descriptions, CTA and disclaimer. |
| `/ai-resume-assistant` | `/admin/public-pages/ai-resume-assistant` | Editable banner, experience, steps, examples and CTA. |
| `/terms`, `/privacy` | `/admin/legal/terms`, `/admin/legal/privacy` | Editable draft and ordered sections; explicit publish required. |
| `/events`, `/events/{slug}` | `/admin/events/settings`, `/admin/events` | Banner, promotions and events; interface labels remain code-defined. |
| `/learning`, `/learning/courses/{course}` | `/admin/learning/courses/catalog-settings`, `/admin/learning/courses` | Catalog settings and course records; not a general-purpose CMS. |
| `/exam-simulator/pmp/details` | `/admin/exam-simulator/pmp` | Existing PMP landing content and question settings. |
| `/daily-challenge`, `/scenarios/{slug}` | Daily Challenge workspace | Challenge records and generation/publication rules; not all page copy. |
| `/community`, `/members` and detail pages | Community moderation and member data | Dynamic records; not all interface text is editable. |
| `/contact` | Configuration, not a dedicated page editor | Contact email/hours are config-driven; UI text/topics are code-defined. |
| `/help-center` | No content editor | Guide articles and headings in React/helpGuides; support tickets are dynamic separately. |
| `/how-to-purchase` | No content editor | Steps, headings and FAQs in React. |
| `/discover-pm` | No content editor | React/data files and browser-local progress. |
| `/simulators`, `/exam-simulator/pmp` | No catalog copy editor | Static browse screen; PMP detail editor is separate. |
| Coming-soon simulator routes | No content editor | Static preview component/route props. |

Page visibility is not the same as content management. Legal and essential pages have protected availability. Public navigation, branding and footer have their own existing admin controls. The source audit does not establish that every UI label or asset is editable.

## Verification
11 TSX files transpiled without syntax errors; CSS parsed. 78/80 selected regression tests passed; the two failing tests also fail on the unchanged input archive (AI usage navigation assertion and pricing comparison row-count assertion). No full type-check, browser test or production build: installed dependencies unavailable. No migration required. Build with `npm run types:check` and `npm run build` after copying changed files.
