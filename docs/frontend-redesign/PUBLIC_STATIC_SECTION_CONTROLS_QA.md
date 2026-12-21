# Independent public content QA

Tests used a disposable copy of the same seeded SQLite database. No production data or provider calls. Comparisons use the unedited CMS defaults and the already approved AI white canvas. Browser: Chromium, 390×844 and 1440×844, light theme, Dhaka timezone, fixed browser clock and reduced motion.

- 74/74 public page-and-width visits returned 200; 74/74 default viewport screenshots matched pixel for pixel. Header/body heading geometry additionally compared through each page. No claim about pixels below the screenshot viewport, all possible data states, or future custom admin uploads.
- 74/74 page geometry comparisons matched. 0 visits produced uncaught page errors; 0 had document-level horizontal overflow.
- 182/182 exposed, registry-backed editor sections allowed an authorized editor to open and save their default values. This validates section round trips, not individual browser edits to every possible field.
- 24/24 browser checks passed for the independently exercised controls below, with 0 browser errors. CMS content was saved through the admin UI and then read back in a separate, unauthenticated browser. Image and icon tests decoded the actual uploaded PNG on the visitor page; no raw test uploads or fixture account records were placed in the source archive.
- Delegated permissions: 23 independent assertions covering viewer/editor separation, accessible page navigation, the public-page-specific upload endpoint and unchanged homepage restrictions.

## Screen comparisons

| Public page | Phone | Desktop |
|---|---|---|
| `/` | Matches | Matches |
| `/daily-challenge` | Matches | Matches |
| `/scenarios/qa-challenge-long` | Matches | Matches |
| `/newsroom` | Matches | Matches |
| `/newsroom/qa-archive25-news` | Matches | Matches |
| `/insights` | Matches | Matches |
| `/insights/green-sustainable-projects` | Matches | Matches |
| `/learning` | Matches | Matches |
| `/community` | Matches | Matches |
| `/posts/1` | Matches | Matches |
| `/members` | Matches | Matches |
| `/members/1` | Matches | Matches |
| `/pricing` | Matches | Matches |
| `/pricing?view=membership` | Matches | Matches |
| `/explore-ai` | Matches | Matches |
| `/ai-resume-assistant` | Matches | Matches |
| `/ai-resume-assistant?view=builder` | Matches | Matches |
| `/discover-pm` | Matches | Matches |
| `/search` | Matches | Matches |
| `/how-to-purchase` | Matches | Matches |
| `/about` | Matches | Matches |
| `/help-center` | Matches | Matches |
| `/contact` | Matches | Matches |
| `/contact?view=support` | Matches | Matches |
| `/refund-policy` | Matches | Matches |
| `/privacy` | Matches | Matches |
| `/terms` | Matches | Matches |
| `/terms?view=policies` | Matches | Matches |
| `/terms?view=browser-data` | Matches | Matches |
| `/events` | Matches | Matches |
| `/simulators` | Matches | Matches |
| `/exam-simulator/pmp/details` | Matches | Matches |
| `/simulators/scrum` | Matches | Matches |
| `/simulators/capm` | Matches | Matches |
| `/coming-soon` | Matches | Matches |
| `/login` | Matches | Matches |
| `/register` | Matches | Matches |

## Browser edit checks

- Pass · guest cannot open editor
- Pass · compare-plans growth-banner guest visible
- Pass · compare-plans banner guest visible
- Pass · about banner guest visible
- Pass · daily-challenge banner guest visible
- Pass · newsroom banner guest visible
- Pass · insights banner guest visible
- Pass · community-public banner guest visible
- Pass · public-search banner guest visible
- Pass · member-directory banner guest visible
- Pass · discover-pm-public intro guest visible
- Pass · policy-centre banner guest visible
- Pass · browser-data banner guest visible
- Pass · how-to-purchase banner guest visible
- Pass · public-support complaints guest visible
- Pass · refund-policy banner guest visible
- Pass · simulator-catalog pmp guest visible
- Pass · simulator-previews capm guest visible
- Pass · launch-content countdown guest visible
- Pass · explore-ai banner guest visible
- Pass · ai-resume-assistant banner guest visible
- Pass · admin image upload and saved image appears on public card
- Pass · admin icon upload and guest rendered icon
- Pass · signed-in legacy feature keeps its original placeholder and return action

## Additional regression and access verification

- Production client and server-rendered builds and TypeScript passed on the exact packaged application source.
- Combined targeted static Laravel run: 37/40, 1,649 assertions. The same three legacy report-route assertions fail on the exact baseline and candidate; no new failure names. Independent tests separately verified Courses/Events settings (16/16, 302 assertions), Homepage controls (7/7, 152 assertions), and all section schemas listed in [the registry inventory](PUBLIC_STATIC_EDITOR_INVENTORY.md).
- Static frontend suite: candidate 53/64 compared with baseline 49/63; no new failure names. Pre-existing failed checks remain documented rather than hidden.
- Additional final Explore verification (9/9): admin upload and removal; guest desktop header and homepage hero; mobile guest and signed-in More; all 12 fixed destinations; keyboard Escape and focus return; public résumé example glyphs; and live raster decoding while AI at PMwaypoint stayed white. No page errors.
- Editor permissions are still scoped. Read-only staff cannot save or upload. Public-page editors use their own authorized upload endpoint and gain no Homepage access. Courses and Events keep their existing owning permissions.
- Date/time and signup behavior for Coming Soon are unchanged. Static content and the existing countdown setting use one database read. The original layout was visible with no CMS overrides.
- Generated content, provider/model configuration, jobs, queues, generation settings, and scheduled commands were not modified. No live service was called and nothing was deployed.

## Visual references

- [Phone default comparison at 390 px](public-static-qa/public-defaults-390.webp)
- [Desktop default comparison at 1440 px](public-static-qa/public-defaults-1440.webp)

The archive contains source only. Staging should retain persistent uploads and its own environment configuration, install packages from the lockfiles, and build with `npm run build:ssr`. No new migration is required. Existing uploaded content still depends on the environment’s public storage configuration.
