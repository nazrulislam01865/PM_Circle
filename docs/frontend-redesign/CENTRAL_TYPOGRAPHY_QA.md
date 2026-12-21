# PMwaypoint centralized typography

Source: supplied [Frontend Design Discovery Master Specification](reference/PMwaypoint_Frontend_Design_Discovery_Master_Specification_V1.0.md), §2.3 / Option A. The uploaded and repository copies are identical (SHA-256 `251fc53d66b9b377d7f20b7a13a9d4d2f9b548d77d00a33bad3abd6003906a8e`). Baseline: `PMwaypoint-Learning-Public-Layout-Fixes.zip`, SHA-256 `544695eecfc68f0dcf8b83d6900fc87eb46f3a7f4a9902e4402e650a7446777b`.

## One place to change a role

The type roles and responsive breakpoint live in `resources/css/pm-frontend-brand.css`. The local font stack and variable fonts are in `resources/css/pmw.css`. Legacy CSS goes through those roles; neither page markup nor a separate mobile stylesheet selects another general-purpose Latin font.

| Role | Desktop / mobile | Weight |
| --- | --- | --- |
| Hero | 46 / 32 px | 700 |
| Page title | 40 / 28 px | 700 |
| Section | 32 / 24 px | 700 |
| Card title | 24 / 20 px | 600 |
| H4 | 20 / 18 px | 600 |
| Subheadline | 20 / 18 px | 500 |
| Body | 16 / 16 px | 400 |
| Long-form reader | 18 / 17 px | 400 |
| Navigation or button | 14 / 14 px | 500 / 600 |
| Secondary caption | 12 / 12 px | 400 |

The headings, body, reader and controls use Space Grotesk first with Noto Sans Bengali for Bengali text. A few semantic `h2` elements are intentionally styled as card titles (e.g. supporting panels and pricing cards). Role is about visual hierarchy, not changing accessible heading structure.

The AI at PMwaypoint campaign heading keeps its specifically requested appearance via named `--pmw-type-ai-campaign`, not an independent page-level scale. The existing seven-label mobile rail keeps its compact 11px role, through `--pmw-type-nav-compact`. Admin (including its sign-in), the exact standalone Coming Soon prototype, generated/printed résumé and certificate artwork, and code/monospace content are not public/member UI roles in this pass. No login, billing, navigation, data, content generation or deployment changes.

Changes cover Home, Learning and certificates, public Courses, Daily Challenge, News / Insights readers, Community, profile, My Growth, usage/billing, legal/support, and career entry screens. Existing fonts were already widely shared; this pass corrects observed semantic role/size drift and binds the retained compact/campaign exceptions centrally.

## QA and evidence

- Production client/SSR build and TypeScript passed. Final manifest SHA-256: `b0089fa2d824aaec1b0a8a7cfebcd6e8374df3aeab283b1c7a5f5e3e570e8353`. This source ZIP does not contain build outputs.
- Full Chrome sweep (before final scoped News body line-height adjustment): 234 distinct guest/member route and viewport combinations, 232 ordinary responses and two expected locked exam checks. No JS page errors or horizontal page overflow. All 5,030 sampled branded text elements responded to a mutation of the centralized font token. Real Latin and Bengali glyphs were inspected in Chromium. The [route matrix](typography-qa/screen-matrix.md) records computed sizes and size-token response, rather than inferring from font declarations.
- Another 48 responsive checks at 320, 360, 768 and 1024 px found no overflow; eight Explore checks passed with Escape focus return. The compact navigation was also checked at 390, 1280 and 1440. Its seven label sizes respond only to the centrally named compact role.
- Nine targeted final browser checks for Home, Compare Plans, and the News reader passed at 320, 390 and 1440 px. News prose measured 17px / 29.75px and 18px / 31.5px (1.75 leading); Compare Plan card titles measured 20/24px at 600 weight.
- Two new central role assertions passed. Focused JS comparison: 26/32 versus 24/30 on baseline, with the same six old failures. Focused Laravel: 11/11, 373 assertions.
- [Phone views](typography-qa/typography-390.webp) and [desktop views](typography-qa/typography-1440.webp) use synthetic browser data. The audit is representative of page families and sampled content roles; it does not test every individual content string, production credential, or workflow.

## Changed files

See [file list](CENTRAL_TYPOGRAPHY_CHANGED_FILES.md). Remaining source, backend, and deployment state are unchanged.
