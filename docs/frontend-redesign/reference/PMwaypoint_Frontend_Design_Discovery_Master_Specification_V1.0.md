# PMwaypoint — Frontend Design Discovery Master Specification

**Version:** 1.0 | **Date:** 19 December 2026  
**Purpose:** AI-ready design and frontend implementation handoff  
**Scope:** Approved discovery CN-00 through CN-11, brand foundation, responsive design system, user journeys and acceptance criteria.  
**Status:** Design discovery approved; interactive prototype V1.0 deployed. Production frontend remains to be implemented and validated.

## 0. Instructions for the AI frontend developer

Treat this document as the design source of truth. Build **one integrated PMwaypoint application**, not a collection of unrelated pages. Read the whole specification before implementing individual features. Preserve the approved content order, information architecture, branding, interaction patterns, and visual distinctions between modules.

- First inspect the existing project, components, routes, assets, API contracts and frontend framework. Fit the implementation into that codebase; do not rewrite the entire stack without approval.
- Implement common tokens, responsive shell, shared components, reusable state and service interfaces first. Then implement modules in the sequence in CN-11.
- Keep all approved choices. Do not reintroduce rejected options, invent additional menu structures, replace typography, or create a second design language for News & Insights.
- Do not generate images unless explicitly authorized. Use existing approved assets or context-specific placeholders with stable aspect ratios and accessible alternative text. Keep asset paths replaceable.
- Do not fabricate news sources, professional credentials, ratings, scores, user statistics, or release dates. Fictional fixtures are allowed for mock mode only and must be distinguishable from live content.
- For existing production systems, integrate verified APIs and permissions rather than assuming endpoint names or business rules. The prototype uses simulated services and local persistence; production must use real backend authorization.
- If a requirement is unclear or conflicts with the existing implementation, identify the exact conflict and request a decision. Never silently override an approved requirement.
- Provide an implementation summary, test evidence, changed files, remaining gaps and any decisions requiring approval.

**Visual reference:** [Interactive prototype V1.0](https://pmwaypoint-growth-prototype.md-islam-aminul.chatgpt.site). Private preview; ChatGPT sign-in/access may be required. This is an illustrative reference, not a pixel-perfect or complete production implementation. Where prototype behavior or sizing differs from this specification, follow the approved design requirements here.

**Source:** PMwaypoint Master Brand Guidelines V1.0 (19 Dec 2026) and the approved discovery sessions CN-00–CN-11. This is a consolidated handoff, not a verbatim transcript. Proposed technical details and unresolved decisions are explicitly marked. Exact final production artwork is pending.

## 1. Brand foundation and product direction

| Element | Approved direction |
|---|---|
| Official name | PMwaypoint (exact capitalization; no spaces) |
| Category | Professional Growth Platform |
| Brand promise | Get better. Every day. |
| Supporting line | Professional growth, one day at a time. |
| Positioning | Professional learning, career development and community with AI-assisted practical growth |
| Market | Bangladesh first, global by design |
| Core expertise | Project management; broader professional disciplines supported |
| Philosophy | Progress over perfection |
| AI positioning | Human-first, AI-assisted growth; AI supports thinking and learning, not the brand's sole identity |
| Creative direction | The Daily Progress |
| Visual direction | Hybrid: typographic, editorial photography, and simple graphics |
| Personality | Modern, friendly, intelligent, trustworthy, inspirational, supportive; youthful but professional |

Purpose: make professional growth practical, accessible and meaningful. Vision: become a trusted global platform where professionals learn continuously, connect and prepare for opportunities. Mission: bring practice, community, industry insights, career readiness and AI-supported learning together.

### 1.1 Audience and motivations

| Audience | Primary needs |
|---|---|
| University students and fresh graduates | Direction, practical knowledge, first-job readiness |
| Job seekers and career switchers | Confidence, career preparation, employability |
| Early-career professionals | Real-world practice, feedback, improvement |
| Mid-career professionals | Relevant skills, industry knowledge, career progression |
| Experienced professionals and leaders | Perspectives, discussion, better decisions, peer learning |
| Certification aspirants | Focused practice, exam readiness |

Unlike a general professional network, PMwaypoint should provide a concrete reason to return: learn something useful, test your thinking, receive constructive feedback, identify the next step, and meet others doing the same. Avoid turning the platform into a popularity contest, a generic job board, an overwhelming learning dashboard or an AI marketing page.

### 1.2 Growth loop and communication

Discover → Practice → Get feedback → Learn what to improve → Connect → Return.

Core experiences at launch:
1. Daily Challenge — practical scenarios, response, AI-assisted evaluation, learning feedback and perspectives.
2. News & Insights — industry news, trends, analysis, research and professional insights.
3. Community — professional discussions, questions, experiences, resources and networking.
4. My Growth — unified personal workspace supporting the other three modules.
5. Professional profile — identity, professional history, selective learning and contributions.

Future experiences: exam simulators (PMP first and other certifications later), AI Resume Assistant, AI Interview Preparation, AI-assisted Courses, personalized learning and career roadmaps. Make them discoverable as coming soon; do not expose fake active workflows.

Voice: clear, thoughtful, natural, supportive, useful and globally accessible. Use short actionable copy, everyday language, sentence case and practical examples. Avoid inflated promises, jargon, clickbait and AI-as-authority claims. Focus on the user's benefit rather than technology.

## 2. Master brand and shared UI system

### 2.1 Wordmark and visual assets

- Typographic wordmark: upright bold **PM**, slightly slanted **waypoint**, modern and compact.
- Wordmark uses Deep Ink and Electric Violet on light backgrounds. Provide monochrome white and dark treatments where appropriate.
- Separate icon is optional. Rising W is a preferred exploratory combination-mark direction; do not invent final vector artwork or add a dot above W. Connected path/folded ribbon were explored but are not mandatory.
- Space Grotesk has no native italic. Final custom oblique wordmark is a pending artwork decision; temporary slant is acceptable for prototype only.
- Progress Steps motif: simple increasing blocks; optional Connected Waypoints, Growth Patterns, Focus & Direction. Use sparingly.
- Editorial imagery: authentic diverse professionals, learning, working, discussing, reflecting; Bangladesh and global audiences. Avoid robot imagery, clutter, gratuitous glow or stock-photo clichés.
- Human-centered imagery in hero and community, scenario-related images in challenges, editorial images in news. Until assets are approved, use purposeful placeholders, not generated imagery.
- Social direction: The Daily Progress cover, Hybrid visuals, 45% typography / 40% photography / 15% graphics as a working portfolio mix. Social brand and in-product style should remain consistent.

### 2.2 Approved palette

| Token | Hex | Usage |
|---|---|---|
| Electric Violet | #5535D4 | Primary buttons, selected states, links, brand accents |
| Fresh Mint | #40DCC0 | Positive emphasis, highlights, feature cards; Deep Ink text on mint |
| Deep Ink | #211D35 | Primary text, dark brand surface |
| Soft Lavender | #F8F7FC | Subtle section backgrounds and surfaces |
| Pure White | #FFFFFF | Primary canvas, cards, reader |
| Slate Grey | #716D80 | Secondary text, metadata |

Use neutral borders and subtle shadows derived from these colors. Semantic error/warning/success treatments may use accessible semantic tones when necessary, not as alternative module branding. Never use mint text on white for important text. Verify contrast and affirmative/error states with text as well as color.

```css
:root {
  --brand-primary: #5535D4;
  --brand-accent: #40DCC0;
  --text: #211D35;
  --surface: #F8F7FC;
  --canvas: #FFFFFF;
  --muted: #716D80;
  --font: "Space Grotesk", "Noto Sans Bengali", sans-serif;
  --space-unit: 8px;
  --radius-card: 12px;
  --radius-button: 8px; /* recommended implementation token */
  --content-max: 1280px; /* working layout target */
  --reader-max: 760px;
}
```

### 2.3 Typography (Option A)

Space Grotesk for all Latin-script interface text, headings, articles, courses, challenges, AI feedback, forms and dashboards. Proposed Bangla fallback: Noto Sans Bengali. Ensure Bengali and other unsupported scripts render correctly. Do not replace the approved font with Chakra Petch, Arial, a newspaper serif or a separate module font. Although 800 was initially requested, approved master guide uses native 700 because Space Grotesk does not provide 800.

| Role | Desktop | Mobile | Weight |
|---|---:|---:|---:|
| Hero headline | 46px | 32px | 700 |
| H1 / page title | 40px | 28px | 700 |
| H2 / section title | 32px | 24px | 700 |
| H3 / card title | 24px | 20px | 600 |
| H4 | 20px | 18px | 600 |
| Subheadline | 20px | 18px | 500 |
| Body / general UI | 16px | 16px | 400 |
| Long-form body | 17–18px | 16–17px | 400 |
| Nav / button | 14px | 14px | 500 / 600 |
| Secondary caption | 12px | 12px | 400 |

Reader standards: 1.7–1.8 line height, 16–20px paragraph gap, left-aligned text, approximately 60–75 characters per line, 680–760px reading width on desktop. Do not use exaggerated headline sizes from an incidental prototype when implementing final frontend. Provide visible focus, good contrast and zoom/reflow support. Adjustable reading size, distraction-free mode and dark mode were proposed—not approved launch requirements.

### 2.4 Layout, interaction and responsive standards

- Clean, minimalist, spacious, UI/UX-first, balanced density. Use 8px spacing grid. Desktop card padding 24–32px and section gaps 64–96px; adapt down on tablet/mobile. Use 12px card corners and a consistent button radius.
- Desktop main container around 1280px, centered, ample gutters; 12-column grid is a working implementation option. Main/sidebar pages approximately 70:30; article/challenge details use a focused reader.
- Desktop 3-column library cards; tablet 2; mobile 1. Editorial asymmetric grids collapse in reading order. On narrow screens use full-width controls, stacked layouts and scrollable tab bars where needed.
- Suggested implementation breakpoints (not separately approved): mobile <768px, tablet 768–1023px, desktop ≥1024px. Validate at 320, 360, 390, 768, 1024, 1280 and 1440px widths. Use content-driven breakpoints where necessary.
- Desktop shared sticky top navigation; mobile compact header plus bottom navigation. Sidebars stack after primary content or move to relevant contextual panels. Keep mobile bottom navigation and fixed controls from overlapping content.
- Use accessible semantic HTML, keyboard navigation, dialog focus management and escape/back behavior, reduced-motion preference, WCAG AA contrast target, touch targets ~44px, descriptive labels and alt text.
- Reuse buttons, cards, tags, avatars, filters, tabs, inputs, progress bars, notification items, empty states, toasts, skeletons, modals, document reader and responsive layout components. Keep animation subtle and purposeful.
- Primary button violet; secondary tint/outline; neutral actions quiet; destructive actions clearly labeled and confirmed. Do not use ornamental badges or redundant copy.
- Design distinguishable but consistent module experiences: Challenge is practice-led/bento/calendar; News & Insights is editorial/asymmetric and reading-led; Community is people/discussion-led; My Growth is personal and private. Do not use different primary palettes or typography.

## 3. Approved session registry

| ID | Approved version / selected design | Scope |
|---|---|---|
| CN-00 | V2.0 / GN04 | Global navigation architecture, unified My Growth, bottom mobile navigation, progressive expansion |
| CN-01 | V2.0 / A, mixed hero | Homepage — daily growth hub, guest preview, balanced density |
| CN-02 | V2.0 / Hybrid | Daily Challenge list, weekly calendar, image cards, compact personal progress |
| CN-03 | V2.0 / Reading Room | Challenge details, response, simple AI evaluation, perspective wall |
| CN-04 | V3.2 / NR05, AC02 | News & Insights editorial list, compact brief, geography filter, prominent disclosure, three classification groups |
| CN-05 | V2.0 / Hybrid | Article detail, conditional summary/navigation, reading progress, comments |
| CN-06 | V2.0 / Growth Commons hybrid | Community feed, compact intro, modal composer, follow, anonymity, structured posts, Like + Clap |
| CN-07 | V2.0 / Hybrid | Community post detail, controlled replies, expandable composer, anonymity, highlighted answer, relevant sorting |
| CN-08 | V2.0 / Hybrid, PH01 | Professional profile, four tabs, selective learning, custom cover, milestones |
| CN-09 | V2.0 / Hybrid | Profile editing, optional onboarding, hybrid privacy/save, record modal, achievement visibility, three previews |
| CN-10 | V2.0 / Hybrid | My Growth and supporting screens, search/notifications, email + Google, progressive membership |
| CN-11 | V1.0 | Complete interactive prototype implementation plan and approved execution configuration |

The latest approvals supersede earlier concepts and drafts. The name **News & Insights** replaces earlier Newsroom, AI Newsroom and Insights-only naming throughout navigation, headings and links.

## 4. CN-00 — Global Navigation Architecture V2.0

### 4.1 Shared shell

Desktop:
```
[PMwaypoint] [Home] [Daily Challenge] [News & Insights] [Community] [Explore ▾]
                                       [Search] [Saved] [Notifications] [Avatar ▾]
```
Guest: replace private account functions with Sign in and Join free as appropriate; retain search and public discovery. Active module visibly indicated.

Mobile:
```
[PMwaypoint]                          [Search] [Account / Notifications]
                         page content
[Home]       [Challenge]       [News]       [Community]       [More]
```
More opens the centralized module launcher and account shortcuts. The short mobile News label refers to News & Insights; page and full labels remain News & Insights. Do not add another top-level menu for each future feature.

### 4.2 Module registry and access

| Group | Module | Initial availability |
|---|---|---|
| Discover | News & Insights | Active, guest preview |
| Practice | Daily Challenge | Active, guest preview; member participation |
| Connect | Community | Active, guest public preview; member interactions |
| My Growth | Personal dashboard, activity, progress, saved, milestones | Members only |
| Learn / Advance | Courses, exam simulator, resume assistant, interview preparation | Coming soon; progressively activate when released |

Use a centralized registry containing module key, display label, route, icon, group, access policy, availability, feature flags and display order. Derive desktop/mobile menu and Explore from this registry. Future courses and career tools are not active journeys at launch.

Account menu: My profile, My Growth, Saved content, Membership, Account settings, Privacy, Help & support, Sign out. Saved is the same unified workspace collection, not a separate module-specific database. Use breadcrumbs or contextual tabs inside modules when useful. Keep global search consistent, maintain scroll/filter state on back navigation where practical, and route unauthorized member actions to sign-in with intended destination preserved.

## 5. CN-01 — Homepage V2.0: The Daily Growth Hub

Guest preview, balanced density, mixed hero: text + human imagery + relevant product/activity snippets. The hero should communicate the benefit immediately, not a feature catalog.

```
Shared header
[Get better. Every day.        | Human portrait(s), soft graphic
 Short supporting copy         | Today's challenge card
 Start growing / Explore       | Latest insight + 2–3 small avatars]
[Today on PMwaypoint: compact relevant activity summary]
[Your daily brain gym — D03 bento: scenario | 5-minute practice]
[Think/respond]       [AI feedback]        [Improve]
[News & Insights — lead editorial | compact supporting stories]
[Grow together — community conversations]
[The everyday habit — read | think | learn from others]
[More ways to grow — 2x2 larger future feature preview cards]
[Final concise CTA]
Footer
```

- Hero: white/soft lavender, left headline and actions, right human portrait placeholders with transparent-feeling layout and light graphic. Include today's challenge and one latest insight; two or three small circular member imagery placeholders beside the latest insight, not unrelated decorative imagery. Mobile: text first, visual second, preserve legibility.
- Today summary: compact counts or activity signals, only real metrics in production; no inflated community numbers.
- Daily Brain Gym D03: violet scenario feature, mint lightweight time/effort cue, three compact action cards. Tell the user what they will do and learn. Avoid a second giant dramatic marketing banner.
- News & Insights: editorial lead story with image and metadata, supporting stories, relevant topic/category links.
- Grow together: show meaningful real community posts or mock fixtures, not a feed clone; participation requires membership.
- The everyday habit: understated small habits and real progress; no dramatic claims or gamified pressure.
- Coming attractions / More ways to grow: large 2x2 preview cards for Exam Simulator, AI Resume Assistant, AI Interview Preparation, AI-assisted Courses. Mark coming soon, do not imply availability or release dates.
- Footer: brand, relevant navigation, help, legal and copyright; omit redundant links if already accessible.

## 6. CN-02 — Daily Challenge list V2.0: Hybrid Brain Gym

```
[Daily Challenge / concise introduction]
[Today's scenario image + feature CTA | 5-min practice / AI feedback]
[Weekly calendar                              | compact my progress]
[All Challenges | My Activity | Saved]
[Search] [Topic] [Difficulty] [Status] [Date] [Sort] [Grid/List]
[Image card] [Image card] [Image card]
[Image card] [Image card] [Image card]
[Load more / pagination]
```

- Weekly calendar with clear today and completed states and navigation to available challenge dates. Do not rely solely on color. Compact aggregate cards: completed, average score and streak if data is meaningful. Guest sees public content only; private progress hidden.
- Library card: image, relevant topic, title, scenario excerpt, published date, difficulty, estimated duration, status and score (owner-only). Bookmark and click-through. Show 3/2/1 cards per row according to device.
- Tabs All Challenges, My Activity, Saved; latter two member-only and backed by shared activity/bookmarks. Search, topic, difficulty, completion/status, date/calendar and sort work together; clear/reset filters. Grid/list display selection and load more. Preserve filters when returning from a detail.
- Handle no results, no activity, saved empty, loading, network error and not-yet-published state. Avoid a complex analytics visualization on this page.
- Daily publication schedule and archived participation eligibility come from configuration/backend. Prototype may use fixed sample dates. Do not hardcode an unapproved cadence or allow duplicate official submissions.

## 7. CN-03 — Daily Challenge details, submission and evaluation V2.0

Selected CD01 Reading Room. Center focus on professional scenario and response. Simplified growth feedback; no radar, complicated graphs or separate oversized dashboard.

```
Breadcrumb / publish date / tags / bookmark / share
Challenge title + difficulty, topic, duration
Scenario cover
Situation description
[Question / challenge prompt]
[Response textarea + draft status + visibility + Submit]
[After submission: response | evaluation status]
[AI feedback: score /10, 3–5 concise criterion bars]
[Strengths | improvement | suggested next step]
[Learning takeaway]
[Perspective wall: participant responses + Helpful]
[Conversation / comment area as permitted]
```

### 7.1 Submission interaction

- Read the context first; avoid showing other participants' responses before the user's submission where the approved perspective-wall behavior applies.
- Free-text response; recommended 80–200 words as guidance, not a hard rule. Show validation, meaningful minimum requirement from backend, draft recovery and character/word guidance.
- Visibility choices: Public, Anonymous, Private; clarify audience at submit. Default Private is a conservative implementation recommendation; confirm if business policy differs.
- One official response per challenge per user. Prevent duplicate submissions with UI disabled state plus server enforcement. A simulated or pending response is not a second attempt.
- After submit: pending/loading → evaluation success or error/retry. Save submitted answer and its status independently of AI success. Allow recoverable failure and controlled retries via backend configuration.
- Protect private responses and evaluations. Anonymous display never exposes underlying author through public payloads, profile link, notifications or share metadata. Guest can read allowed scenario preview but must register/sign in to respond.
- Historic challenge read access, eligibility to participate, retry limits and cadence are configurable business decisions; align with existing API rather than prototype assumptions.

### 7.2 AI evaluation and learning

Use a score out of 10 with a compact ring or number and 3–5 understandable rubric criteria, suggested five:
1. Understanding and relevance
2. Critical thinking
3. Practicality
4. Decision-making and reasoning
5. Clarity of communication

Each criterion shows score and brief feedback; overall score and exact weighting from assessment contract. Never present AI score as definitive professional ability. Display strengths, improvement areas, actionable suggested next step and concise key takeaway. Keep feedback supportive, specific to the response and readable. Prototype deterministic mock score must be marked simulated; real scoring is a backend/AI service responsibility. Avoid ranking users by scores.

### 7.3 Perspectives and conversation

Show other eligible submitted responses after participation, with author identity/anonymous label, text and Helpful action. Respect visibility. Keep challenge replies/conversation simple and separate from complex threaded social feeds; controlled comments only where permitted by challenge rules. The approved design does not require a complex comment tree. The production configuration may constrain response/comment frequency; confirm with existing module rules.

## 8. CN-04 — News & Insights list V3.2 (NR05 + AC02)

Editorial and discovery-led; visually distinct from Daily Challenge through composition, not a new brand. Retain Space Grotesk, approved palette, rounded cards, shared navigation, spacing and UI controls.

```
[News & Insights — Stay curious. Stay ahead.]
[Prominent AI-assisted content disclosure]
[Search] [Content type] [Topic] [Geography]
[Latest stories | Saved]
[Large lead story 60%: image + headline | 3 supporting stories 40%]
[Compact Daily Brief — 3 concise links]
[Latest articles: AC02 editorial cards 3 per row]
[Load more]
[Related Daily Challenge]
```

- Hero editorial hierarchy: lead story with larger photo and title, three smaller support stories, no weekly challenge calendar or personal scoring.
- Compact Daily Brief: concise curated headlines, date, no second large hero. On filtered/search results, replace default editorial sections with relevant results rather than suggesting unrelated content.
- AC02 card: rounded 16:10 image, content type tag, headline, short description, primary topic and geography, date and read time, bookmark. Editorial border-light or borderless composition; titles not truncated so far that meaning is lost. Card click opens article details.
- Keep type/topic/geography as separate filters. Multi-select controls where supported, apply/reset and communicate selections. Saved news uses the common saved service.
- Prominent plain-language disclosure of AI assistance, with actual sources and editorial status in article. Do not imply unverified material is fact. Editorial style should be readable, objective, concise, not tabloid.

### 8.1 Mandatory AI content classification

Every generated/published item contains three classification groups. Use controlled vocabulary and validate before publishing.

| Group | Selection rules |
|---|---|
| Content type | Exactly one: News, Insights, Trends, Analysis, Research & Reports |
| Topic | One required primary topic, optionally up to two secondary topics from controlled vocabulary |
| Geography | At least one relevant value; allow multiple where evidence/context supports it. Bangladesh, Asia, Global as initial filter groupings; additional approved regions/countries can extend. |

Content type definitions: News = a timely verified event or development; Insights = meaningful professional perspective or practical interpretation; Trends = observable pattern/change over time; Analysis = deeper explanation/implications; Research & Reports = evidence-based findings from a study, survey or report. Choose the dominant purpose, not every possible type. Topic examples: Project Management, Business Analysis, Product Management, Career Growth, AI & Technology, Leadership, Communication, Agile, and approved industry topics. Geography should reflect subject/evidence, not author location by default. Do not assign Global simply because an item is published online.

Suggested front-end classification data shape (adapt to API): `contentType: enum`, `primaryTopicId: id`, `secondaryTopicIds: id[]`, `geographyIds: id[]`. Use actual configured values; enforce one type and primary topic, secondary limits, at least one geo; distinct selections only. AI generation must return these fields; validation/moderation occurs before publication.

## 9. CN-05 — News & Insights article details V2.0

Selected hybrid Smart Reading Room. Focus on reading comfort; avoid distracting sidebars around the central article.

```
[News & Insights / type] [Share] [Save]
[Type · Topic(s) · Geography]
[Headline]
[Subtitle / summary]
[Editorial identity · date · reading time]
[AI-assisted disclosure]
[Editorial cover]
[At a glance — conditional]
[Article navigation / TOC — conditional]
[Body: descriptive section headings, paragraphs, meaningful lists]
[Optional quote / table / statistics if supported]
[Key takeaway / professional relevance when applicable]
[Sources with links and dates]
[Tags]
[Comments + reply / Helpful]
[Related articles] [Related challenge CTA]
```

- Thin non-intrusive reading-progress indicator tied to article reading length. Use responsive central reading column, proper heading hierarchy, line height and text spacing.
- At a glance summary appears if useful for longer/analytical content. Do not force it on short news. Table of contents appears only where article has meaningful sections, anchors to actual headings and works on mobile.
- Allow long-form headings, lists, tables with accessible labels/responsive horizontal scroll, quotes, emphasis and verified statistics. No fabricated figures or sources. Show source links, source name and date from backend. Explain relevance to Bangladesh when applicable; avoid forcing a generic relevance paragraph.
- Standard content body generally 300–600 words, may be longer when necessary; not a rigid length cap. Render rich text safely, sanitize any generated HTML, link external references appropriately.
- Save and share through shared service. Reading progress is visual, not a false completion claim; track actual reader activity per configured rules.
- Comments: expandable composer, max 2,000 characters as working limit; one controlled reply level; Helpful reaction; moderation and reporting. Empty/error/loading/pending states. Guest reads permitted public comments, member contributes. Do not publish unverifiable news generated by AI. Demo articles clearly fictional.

## 10. CN-06 — Community Feed V2.0: Growth Commons

Selected hybrid, compact intro, modal composer, follow networking, anonymous posting, structured classification, both Like and Clap.

```
[Grow together — brief introduction]
[Main feed ~70%                        | Sidebar ~30%]
[Start conversation… modal launcher    | Profile / My Growth]
[For you | Latest | Following          | Conversation in focus]
[Search/type/topic/sort                | Popular topics]
[Post: author, context, type/topic     | People to follow]
 Title (optional), body, attachment    | Today's challenge]
 Like · Clap · Comment · Save · Share  | News & Insights]
[More posts]
```

- Guest gets a public latest preview; no author identity leakage and no private content. Members get For you, Latest, Following, structured filters and a feed ranking based on relevance, recency, quality and followed people; exact weights are backend/operational policy, not frontend guesswork.
- Modal compose, full-screen or sheet on small devices: mandatory type and topic, optional title, body, optional attachment, anonymity toggle, clear publish action and validation. Preserve draft on accidental dismissal where possible. Suggested body limit 3,000 characters, configurable.
- Post types: General Post, Question, Experience, Discussion, Achievement, Resource. One required topic selected from shared taxonomy; not a free-form required tag.
- Anonymous participation is explicit and optional. Display neutral avatar/name and don't expose author links or identifying profile metadata. Authenticated ownership and moderator audit retained privately in production.
- Post header shows permitted author identity, headline, time, Follow/Following, menu. Body readable, supports safe formatting / approved images; expand or open detail for longer content. Cards distinguish content from author without excessive borders.
- Reactions: Like and Clap available; one reaction per member per content item, mutually exclusive, toggle/remove counts consistently. Post actions Comment, Save, Share, Follow; author can edit/delete, others hide/report; report reason, submitted acknowledgment, moderation outcome when applicable.
- Sidebar: profile/shortcuts, conversation in focus, popular topics, people to follow, current challenge, relevant news. Stack below feed or place contextually on mobile. No giant introductory banner.
- Feed states: loading, empty Following, no filter results, hidden/reported content, pending review, rejection with useful user feedback, deleted/unavailable post. Simulated moderation for prototype; actual policy/queue backend-controlled.

## 11. CN-07 — Community Post Details V2.0

```
[Community / Conversation]
[Complete post with author + actions | Author (not shown if anonymous)]
[Comments · Relevant/Latest/Oldest  | Related conversations]
[Expandable composer                | Community guidelines]
[Highlighted answer if Question      | Current challenge]
[Comment / Like · Clap · Reply       | News & Insights]
  [One-level visible replies]
```

- Same post card identity, engagement state, saved status and follow state as feed. Complete post body, no truncated detail. Back navigation retains feed context where practical.
- Expandable comment composer, immediate validation, pending and error state, privacy/anonymity toggle. Anonymous replies retain an appropriate per-conversation identity; never expose actual profile identity publicly.
- Controlled reply structure: one visible nested level, deeper responses handled without indefinite indentation; parent context retained. Mobile shall remain legible. One level also applies to news comments.
- Comment Like and Clap mutually exclusive; post and comment reaction state independent. Default relevant sort; alternate newest/oldest. Highlighted answer only on Question posts, at most one, controlled by question author; may change/remove selection; highlight label is a meaningful state, not global leaderboard.
- Author may edit/delete own post or comment, close/reopen comments where supported; report/hide other content. Disable composer when comments are closed. Confirm destructive actions and show correct empty or unavailable state.
- Related sidebar: author (omit for anonymous post), related discussions, guidelines, Daily Challenge, News & Insights. Notifications from follows, replies, reactions and highlighted answers follow shared settings and never leak anonymity. Moderation workflow shared with CN-06; enforce ownership on server.

## 12. CN-08 — Professional Profile V2.0 (PH01, hybrid)

Professional identity + visible learning + community contribution, not a copy of another social network.

```
[Custom or branded cover]
[Avatar overlapping cover] [Name, role, location]
[Follow or owner Edit profile / My Growth] [Share]
[Followers / Following]
[Overview | Activity | Learning | Professional background]
[Primary tab content                       | Skills]
[About, selective learning, contributions  | Interests]
[Experience/education/certifications       | Milestones]
                                           | People / Certifications / Links]
```

- PH01 compact recognizable cover/avatar/header; user custom cover with branded default fallback. Name, headline, location, optional professional details. Owner actions Edit profile, My Growth, Preview; other member Follow/Following and share where appropriate. Public follower/following lists only as permitted.
- Exactly four profile tabs: Overview, Activity, Learning, Professional background. Overview curated about, relevant learning, contributions and key professional history. Activity public/permitted posts and contributions; no anonymous activity linkage. Learning visible selected topics, progress summaries and earned achievement only when expressly shared. Professional background includes repeatable experience, education, certifications and relevant professional information.
- Sidebar contains skills, interests, milestones, people, certifications, professional links; render useful sections only, respect privacy.
- Learning visibility selective, not full disclosure. Private scores, AI feedback, drafts and saved content never appear publicly. Milestones earned based on actual state, no fake badges; achievement visibility individually controlled. Profile counts and records respect contextual/global permissions.
- Future integration points for courses, simulation and career tools within Learning and My Growth—not new profile tabs by default.
- Views: owner, signed-in member, guest. Each sees only authorized sections. Full profile may be restricted by overall privacy. Show meaningful restricted state rather than exposing data in HTML.

## 13. CN-09 — Profile Editing & Privacy V2.0

Hybrid editing: dedicated profile workspace with contextual editing access. Optional onboarding, adaptive completion, hybrid save, modal repeatable records, centralized plus contextual privacy.

```
[Profile | Edit profile | Preview]
[Adaptive completion + recommendation]
[Section navigation       | Selected section form]
 Basic information         | Field labels, validation
 About                     | Contextual visibility when applicable
 Experience                | Save changes
 Education                 | Add/edit record in modal
 Certifications
 Skills & interests
 Professional links
 Achievements
 Privacy
```

- Optional onboarding steps: identity, career, interests, ready. Skip or return later. Do not block ordinary access on nonessential fields.
- Basic: photo, cover, name, headline, location, public professional fields, private email/account identifiers. Upload/replace/remove and preview/crop when supported. Default branded cover and avatar initials. Validate file type, size, safe rendering and text.
- About in section editor. Experience, education, certifications in repeatable record modals; add/edit/delete with validation, date ranges and confirmation where required. Skills/interests, links editable. Use field-specific labels and constraints rather than one generic record form if API has richer data.
- Hybrid save: explicit Save changes for section forms and records, recover draft where possible; contextual privacy toggles may save immediately with confirmation feedback. Make unsaved changes visible and guard navigation; prevent accidental loss. Show optimistic or pending state and failed-save retry without losing data.
- Adaptive profile completion based on relevant user stage and provided optional fields; do not penalize a student for lack of career history. Recommend one meaningful next action rather than pressuring full completion.
- Three profile preview perspectives: Owner, Member, Guest. Preview should show actual permission filtering, not merely labels; clearly indicate preview mode and easy return.

### 13.1 Privacy rules and precedence

Visibility options: Public, Members only, Only me. Central overall profile visibility, contextual field/section visibility and individual achievement visibility. **Use the most restrictive applicable permission**. Explicit private-by-design fields remain private regardless of changes to broader profile visibility. For example, overall Members only and experience Public → members only; overall Public and learning Only me → owner only.

Always private by design: email/phone and sensitive account identifiers, AI scores and individual feedback, saved content, response drafts, private learning records, underlying anonymous identity. Do not put these fields in public client payloads. Public profile APIs should return only permission-allowed data; UI hiding is insufficient security. Owner-only profile editing and permission updates must be backend-authorized. Preview is not a permission bypass.

## 14. CN-10 — My Growth and Supporting Screens V2.0

One private personal workspace, not one dashboard for each module. Selected hybrid dashboard/progress/saved, suggested daily activities, subtle milestones, both search and notification surfaces, hybrid authentication, email and Google, progressive membership.

### 14.1 Dashboard and activity
```
[Good to see you, name — short greeting]
[Overview | My Activity | My Progress | Saved content]
[Compact meaningful metrics of actual activity]
[Suggested for today / next action        | Profile completion]
[Recent activity history                  | Milestones]
[Weekly practice calendar                 | Saved shortcuts]
```
- Suggested rather than mandatory daily activities: one challenge, relevant reading, community participation. Allow optional completion state, use context and user goals. No artificial streak pressure.
- Recent activity shared across challenges, reading, community and future modules. Activity history supports module/type, date and status filters; links to source item.
- My Progress: accessible simple trend and topic practice summaries, selectable period where meaningful, compact score and recent evaluation history. Private by default. Do not fabricate trends for insufficient data; show empty guidance instead. No complex radar.
- Saved content: single collection across challenge, article, post and future supported content. Filter by content type, search/sort, list/grid, remove bookmark and open source. Synchronize save state across cards, details, global saved shortcut and My Growth.
- Milestones: quiet and purposeful, actual earned achievements, optional detail panel and visibility control. Not mandatory competition or fake rewards. Suggested fixture milestones: first challenge, curious reader, learning explorer, community contributor, weekly habit and growth mindset; final earning criteria configurable.
- Future personal course/exam/resume/interview activities plug into the existing workspace, module registry and activity service.

### 14.2 Search and notifications
- Global quick search overlay plus full search results page. Search across approved public challenges/articles/posts/profiles and user-authorized private material. Suggestions or recent searches optional; keyboard access, filter by type, no-results and errors, result deep links. Never index hidden/private content publicly.
- Notifications: header popover with compact recent items and unread status, full notification center with All/Unread filters, mark as read, mark all read and contextual destination link. Respect preferences, ownership and anonymity. Avoid duplicate notification generation.
- Help & support: searchable help center, guide detail, contact/support request with validation, success and error states.
- Legal/privacy/terms and generic 404/error/empty screens use same brand shell. Prototype policies explicitly labeled not production terms.

### 14.3 Authentication, settings, membership
- Hybrid auth layout: calm human welcome/brand message and compact form on desktop; simplified form first on mobile. Email + Google. Sign in, sign up, verification, forgot/reset password, optional onboarding and sign out. Preserve intended return route.
- In demo use fictional identity and simulated verification only. Never request real credentials for mock workflows. Production auth connects to existing identity provider and secure session handling, rate limiting, protected tokens and backend authorization.
- Account settings: Account, Security, Notifications, Privacy, Preferences, Membership, Data & account (working labels). Use profile privacy link to central controls; no contradictory duplicate settings. Password/email changes and sensitive account actions use verified production flows. Show loading/error/success states.
- Progressive membership: Free/current access and coming-soon features. Do not add payments, invented paid tiers or pricing to prototype. Production membership entitlements originate from backend.
- Common guest access: public reads allowed; personal dashboard and protected participation, saved items, follow, comment, profile editing, notifications require membership. Show clear sign-in CTA; never expose private records.

## 15. CN-11 — Approved implementation plan V1.0

| Configuration | Approved value |
|---|---|
| Scope | Complete |
| Execution | Batch, integrated build |
| Visual assets | Later; relevant placeholders now; no image generation |
| Demo persistence | Local |
| Device coverage | All: desktop, tablet, mobile |
| Review checkpoints | Final |
| Demo control panel | Enabled |
| Data and services | Mock data and simulated services, no production integration for prototype |

### 15.1 Recommended implementation architecture

For a new frontend, React + TypeScript, Vite, routing library and reusable icon system are reasonable recommendations; these are not binding if an existing frontend stack is in use. The deployed prototype is buildless HTML/CSS/JS, not a prescription for the production stack.

Suggested layers:
- design tokens, font assets, global styles, layout utilities and shared UI components;
- shell, module registry, routing, feature flags, guest/member guards and deep links;
- domain screens, hooks/state/store and typed services per module;
- shared identity, bookmarks, reactions, comments, follow, notification, activity, preferences, moderation and privacy services;
- mock repositories and fixtures behind replaceable service interfaces; production API adapters only after API contract review;
- common loading, empty/error, modal, toast, accessibility and responsive utilities.

Suggested route map (adapt to existing routing, do not break existing links):
| Module | Routes |
|---|---|
| Home | / |
| Daily Challenge | /challenges, /challenges/:id |
| News & Insights | /news-insights, /news-insights/:slug |
| Community | /community, /community/posts/:id |
| Profile | /profile/:id, /profile/edit/:section, /profile/preview |
| My Growth | /my-growth, /my-growth/activity, /my-growth/progress, /my-growth/saved, /my-growth/milestones |
| Global search | /search?q=... |
| Notifications | /notifications |
| Auth | /sign-in, /register, /verify, /forgot-password, /reset-password, /onboarding |
| Settings | /settings/:section, /membership |
| Support | /help, /help/:slug, /privacy, /terms, /404 |

Route names are recommendations, not approved URL contracts. Module registry is authoritative for menus. Future feature routes should be disabled or clearly coming soon until activated. Existing prototype hash URLs differ from proposed routes.

### 15.2 Data and state contract (front-end working model)

| Entity | Minimum information / purpose |
|---|---|
| User / profile | id, display identity, professional fields, visibility, roles and entitlement; separate private owner data |
| Challenge | id, title, scenario, prompt, topic, difficulty, date/time, reading time, cover, eligibility/status |
| Challenge response | id, challengeId, userId private ownership, body, visibility, draft/submitted timestamp, evaluation state |
| Evaluation | responseId, overall score, criterion scores/comments, strengths, improvements, next step, status/error |
| Article | id/slug, title/subtitle, body/sections, cover, type, primary/secondary topics, geo, source refs, date/read time, AI disclosure |
| Post | id, author display projection, type, primary topic, title?, body, media?, anonymity, time, status, comment policy |
| Comment/reply | id, content target, parentId?, display identity, body, moderation status, timestamp, highlight if eligible |
| Reaction | userId + contentId + type; one active reaction per user/content where supported |
| Bookmark | userId + target type/id; created timestamp; shared collection |
| Follow | followerId + followeeId and timestamp |
| Activity | userId, module, itemId, event, time, status; private |
| Milestone | id, criteria/status, earned date, individual visibility |
| Notification | recipient, type, deep-link target, time, read status; no private identity leakage |
| Record / privacy | profile records, field choices, global visibility, individual achievements and private flags |
| Module registry | module key, label, group, route, status, access, icon, order, feature flags |

Do not expose raw anonymous-author mappings or private data to public clients. Production validation, permissions, idempotency, feed ranking, AI processing, article classification, secure authentication, upload validation and moderation are server responsibilities.

### 15.3 Mock data and demo control panel

Suggested fixtures: about 12 challenges, 12 articles (all content types/geographies represented), 20 posts, 10 profiles, 40–60 comments/replies, 6 milestones, 8 help items, 12 notifications and 4 coming-soon module previews. Use plausible fictional examples without false claims. Include diverse user stages, empty states and sample activity. Seed dates should be clearly demo or refreshed relative to demo clock.

Demo states: Guest, New Member, Active Member, Student; local persistence for seeded and created records, saved content, drafts, preferences, activity, reactions, comments, follows, profile edits and visibility. Reset restores seed fixtures after confirmation. Demo Controls panel switches persona, AI evaluation success/pending/error, moderation approve/pending/reject and pending approval; export/reset local data. Keep the panel out of production. The demo is not a security boundary: local state is inspectable and should contain no sensitive real data. In production, use real independent authenticated users, not persona switching.

### 15.4 Build batches and handoff
1. Brand tokens, shared components, fixtures/service interfaces, responsive shell, registry, navigation, routing and access states.
2. Homepage; Daily Challenge list and complete reader/submission/evaluation/perspective flow.
3. News & Insights editorial list, editorial classification filters, reader, comments and saving.
4. Community feed, composer, post detail, reactions, follow, replies, report and moderation.
5. Professional profile, editing, privacy, onboarding, preview and adaptive completion.
6. My Growth dashboard, activity, progress, saved, milestones; search, notifications, authentication, settings, membership, help and system pages.
7. Cross-module state, responsive device QA, keyboard/accessibility, permissions, empty/error states and final review.

No extra image generation or mid-batch approval checkpoints unless a real conflict requires a decision. Deliver integrated working preview, QA notes and implementation source/change report.

## 16. Definition of done and acceptance checklist

| ID | Test / expected result |
|---|---|
| AC-01 | Exact name, palette and Space Grotesk used across all active screens; no standalone module branding |
| AC-02 | Desktop header, mobile bottom nav, Explore and account menu consistent; coming-soon modules not falsely active |
| AC-03 | Home retains mixed hero, Daily Brain Gym, editorial News & Insights, community, everyday habit, large future cards and CTA |
| AC-04 | Challenge list weekly calendar, filters, cards, private progress, tabs and responsive layout work together |
| AC-05 | Guest can read eligible challenge; member drafts, submits once, receives mock/real evaluation according to mode; errors/retry supported |
| AC-06 | Challenge perspective wall respects submission eligibility, privacy/anonymity and Helpful; scores remain private |
| AC-07 | News list editorial differentiation, AC02 cards, compact brief and three classification filters; correct results/reset |
| AC-08 | News reader readability, conditional summary/TOC, progress, real sources or clearly labeled fixtures, shared save/share, comments |
| AC-09 | Community composer validates type/topic/body, post appears when approved; anonymous identity and moderation respected |
| AC-10 | Like/Clap mutually exclusive; changes synchronize feed and detail. Follow/unfollow, save, share, hide/report work |
| AC-11 | Controlled comments/replies, anonymity, relevant sorting, single highlighted answer on Question, closed/deleted states |
| AC-12 | Profile four tabs, cover default/custom, identity, networking, selective learning and milestone visibility |
| AC-13 | Profile editing records, draft/save and validation, adaptive completion, optional onboarding, all three preview perspectives |
| AC-14 | Privacy precedence verified: public, member, owner views; private scores/feedback/drafts/saved/identity never appear publicly |
| AC-15 | My Growth unifies data, activities, private analytics and saved items; no duplicate bookmark system |
| AC-16 | Search and notifications work in quick and full views; correct result/deep links and read states; no private leak |
| AC-17 | Simulated email and Google, signup/verification/reset, account settings, membership/help and error screens |
| AC-18 | Persona switch, local persistence on refresh, simulation pending/failure and reset/export in demo mode only |
| AC-19 | Keyboard operation, focus, labels, alt text, contrast, reduced motion, readable long-form and no horizontal overflow on all device classes |
| AC-20 | No live AI/auth/payments for mock prototype; no invented facts, no unauthorized images, no fake coming-soon dates |
| AC-21 | Production frontend integrates verified endpoints, handles errors safely, permissions enforced server-side, no private data in public response |
| AC-22 | Existing project architecture and API implementation preserved unless approved change; test evidence and remaining issues documented |

### 16.1 Minimum end-to-end journeys
- Guest → homepage → challenge preview → sign in → response draft → submit → feedback → My Growth/activity.
- Member → News & Insights → type/topic/geography filter → article → read/save/comment → unified saved → unsave.
- Member → Community → create structured question → comment/reply → react → highlight answer → profile/follow/report.
- Owner → edit profile and record → change global/field/achievement visibility → preview owner/member/guest → confirm restrictions.
- Member → search → result → notification → correct item → account preferences/help.
- New member → optional onboarding skip/complete → meaningful empty dashboard. Device widths and screen-reader/keyboard checks across all routes.
- Demo pending/error evaluation and moderation → recover, approve or retry → reload → verify persistence → reset.

## 17. Pending decisions and prototype limitations

Do not mistake prototype simplifications for approved changes.

- Final vector wordmark / optional Rising W mark, licensed production images, exact icon asset pack, original photography and exports await approval.
- Exact production API shapes, URL contracts, authentication, entitlement rules, publishing cadence, retry and archival participation rules, moderation thresholds and feed ranking weights must be checked against existing business specifications. This handoff deliberately does not invent them.
- Final responsive breakpoints, error/semantic palette, component-level spacing and accessibility details are implementation recommendations to validate without altering brand. Reading font comfort should be tested with longer lessons.
- Prototype V1.0 used local mock services, placeholders and a text wordmark. Browser checks confirmed desktop route rendering, challenge submission and community publishing. Separate tablet/mobile device testing, all edge cases and full accessibility/security validation remain outstanding.
- Some advanced interactions (e.g., richer filter/period behavior, draft editing, individual milestone permission behavior, independent personas, image crop, nuanced moderation) are simplified in the prototype. Implement the approved designs in this document rather than copying those simplifications.
- No new frontend scope or production business rules are implied by this consolidation. Future features remain upcoming unless separately approved.

**Final implementation instruction:** Build the approved PMwaypoint experience as a coherent, reading-first, human-centered professional growth platform. The recurring outcome should be clear on every screen: Get better. Every day.
