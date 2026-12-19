# Newsletter implementation report

Updated: 19 December 2026. This report describes the current checkout and the latest user direction. Newsletter is separate from the existing Insights feature.

## Current status

The Manual path works end to end with the real AI connection: generate, review, hero image, publish. On 19 December 2026 an administrator completed two real drafts on the local copy, and one was published. Scheduled (Auto) publishing and drafts based on news feeds have not been run for real. Nothing is committed.

## What is implemented

| Area | Current behavior | Evidence and limit |
| --- | --- | --- |
| Admin shell and tabs | Uses the PMWaypoint header, sidebar, breadcrumb, and compact body navigation for Backend Setup, AI Setup, Review Queue, public Newsroom, and Memory & Logs. Removed the duplicate studio header. | Code, build and desktop/phone rendering checked. Side by side reference comparison pending. |
| Backend Setup | Four stages and Auto/Manual settings use a versioned server record. Pending edits are saved before switching tabs; failed saves stay visible. | Settings round trip, validation, stale version, and permission tests pass. |
| AI Setup | One saved provider, model, and credential choice for both `newsletter_write` and `newsletter_scan`. The shared AI Workspace writer synchronizes both routes in one transaction. The “AI operation” selector is absent. Hero image configuration uses the existing editorial image connection. | **Test connection** and the on/off switch work. Automated tests pass with a faked provider, and the real connection test also succeeded. |
| Review Queue | Lists persisted issues and supports saved edits, validation, private preview, review, exact revision approval, and publish decisions. Corrected the stretched admin grid and removed the full width preview link. | Feature tests pass. Desktop rendering checked; reference comparison pending. |
| Public Newsroom | `/newsroom` lists published `newsletter_issues`; `/newsroom/{slug}` renders a published article. Guest access works. Draft slugs return 404. The older `/newsletter/{slug}` route remains. | Public route and draft exclusion tests pass. Article page checked on desktop and phone; the list page was not captured. |
| Memory & Logs | Reads persisted Newsletter run and deduplication data. | Existing focused tests pass; no new visual comparison. |
| Simulation | Four labelled dry-run scenarios. No campaign delivery, external publication, subscriber mutation, automation activation, or paid provider call. | Dry-run side effect tests pass. |
| Generate Real Draft | Separate paid action in the simulation popup. Live stages, then a link to the draft in the Review Queue. | New tests pass; two real drafts completed. |

## Connected pipeline

- **Readiness:** one card on Backend Setup and AI Setup shows the AI connection, connection test, on/off state, hero image connection, news feeds, queue worker and scheduler.
- **Connection:** the administrator tests the saved connection, then switches newsletter AI on. Switching off is always possible.
- **Summary card:** tokens and cost are planned from the saved settings, prompts and model price, then replaced by measured averages once real runs exist. Monthly spend comes from recorded usage.
- **Failed rewrites:** when a requested rewrite fails, the run keeps the previous paid draft, records this in its stages and applies the normal review rules to it.
- **Setup lists:** topics, audiences, regions and safety exclusions accept several names separated by commas and hold up to 100 entries each. Every entry can be deleted, including shipped ones; topics, audiences and regions keep at least one selected. These lists do not count against the AI input character limit, but their cost is still reserved.
- **Settings:** manual drafts follow the saved freshness window, scan retries follow the saved retry limit, and the prompts take audience, regions and length from the configuration.
- **Details page:** when the step 4 switch is on, the AI chooses a layout and block order from a fixed list. The server validates the choice and the reviewer can change it. The AI never supplies HTML or CSS.
- **Real draft from the simulation dialog:** “Generate Real Draft” starts a paid run from the saved setup, without a topic, and shows its stages live in the same popup. It needs the `newsletter.create` permission. It never publishes by itself; the result goes to the Review Queue, even in Auto mode. Clicking again while such a draft is open follows the same run. If no fresh story passes, it follows the step 3 fallback setting. Running a simulation is still a dry run.
- **Workers:** generation needs `php artisan queue:work --queue=ai-interactive,ai-editorial --tries=1 --timeout=175`. Auto mode also needs the scheduler. `composer dev` now starts an AI queue worker. Restart running workers after a code change, because they keep the old code in memory.

## Problems found and fixed

| Problem | Fix |
| --- | --- |
| Both newsletter AI features were off and could not be tested or switched on from AI Setup | Added the connection test and the on/off switch |
| `gpt-5-nano` is not available to the configured OpenAI credentials | Newsletter scan and write now use `gpt-6-luna` on the local copy |
| Article writing had a 25 second limit | Raised to 50 seconds (`newsletter_write_timeout_seconds`), with low reasoning effort |
| Fixed values overrode the saved freshness and scan retry settings | The saved settings are used |
| The summary card showed invented volumes, token counts and safeguards | Figures come from settings, prices and recorded usage |
| The AI Setup route had no entry in `config/admin-access.php` | Added, together with the two new AI routes |
| Stages were saved only when a run ended | Each stage is saved as it happens |
| Cramped article spacing, and popup buttons overflowing on phones | Corrected in `pm-newsletter.css` |

## Verified real runs

Recorded in the local database on 19 December 2026. Both drafts had no topic or news feeds, so they are general guides.

| Run | Article | Words | Tokens | Writing time | Text cost | Image cost | Result |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 9 | How to Turn Project Ambiguity Into an Executable Plan | 719 | 3,506 | 13 s | $0.00087 | $0.00896 | Published |
| 10 | A Practical Playbook for Bringing AI Into Enterprise Workflows | 725 | 3,596 | 12 s | $0.00089 | $0.00897 | In the Review Queue |

The AI chose the guide layout for both, and both hero images were created. The total is about $0.01 per article.

## Local configuration changes

- Migration `2026_12_19_000001_add_newsletter_page_layout` was applied to the local PostgreSQL database. It adds `newsletter_issues.presentation` and the version 2 prompts. Other environments still need it.
- The local configuration cache was rebuilt. Run `php artisan config:cache` again after configuration changes.
- Newsletter AI was switched on, and its model was changed to `gpt-6-luna`.

## Field and functional coverage

The four Backend Setup stages retain their documented controls: scheduling and caps; topics, audiences, regions, and freshness; deduplication, exclusions, fallbacks, and confidence; editorial quality, images, retries, and monthly cap. Values are saved through `newsletter_settings`, not browser storage. Review fields and publication actions use the Newsletter issue and revision records. The public list uses saved title, category, summary, publication date, and cover; the detail uses saved article body, takeaways, and sources. See `PROTOTYPE_COVERAGE_AUDIT.md` for the reference by reference traceability matrix.

## Remaining gaps and limits

- **Visual fidelity against the reference images is unverified.** Pages were inspected in headless Chrome at 1440 px, and Backend Setup, the article page and the simulation popup also at 390 px, using throwaway data. They were not compared side by side with the references. Previous `docs/newsletter/qa/` images predate the final public Newsroom and single connection changes.
- The public article has likes, saves, sharing, print and reader discussion, reusing the Insights components and service with separate `newsletter_*` tables. Migration `2026_12_19_000005_create_newsletter_engagement_tables` was applied to the local PostgreSQL database; other environments need it before this code is deployed. Members find saved articles under `/newsroom?saved=1`. Administrators cannot save, react or comment, as on Insights. The admin Live Preview feed still shows "–" for like and comment counts.
- No news feed is approved, so feed collection and source-based articles have not been verified with the real provider. Articles are general guides until feeds are added in Memory & Logs.
- Auto mode has not been run for real, and automation is off. In Auto mode, an article that passes the confidence gate is published without review.
- Four other features are still set to `gpt-5-nano` and are enabled: `lesson_ai_assistant`, `interview_answer_review`, `pmp_followup` and `course_starting_point`. They probably fail. They were not changed in this work.
- `NEWSLETTER_ENABLED` defaults to off. Generation and public reading require that deployment switch to be enabled after the deployment is configured. The AI feature records also require administrator activation, a priced model, and a working credential.
- The existing Insights implementation was left separate. Its route and article store were not repurposed for Newsletter. A new screenshot based Insights regression pass has not been performed for the latest revision.

## Checks actually run

| Check | Result |
| --- | --- |
| `php artisan test tests/Feature/Admin/NewsletterTest.php` | Passed: 43 tests, 627 assertions |
| `npx tsc --noEmit` | Passed |
| `node --test tests/Regression/newsletterPipeline.test.mjs` | Passed: 4 of 4 |
| Remaining Feature and Unit tests, compared with the last commit | Many existing failures; no new ones from this work. Not rerun after the Generate Real Draft change |
| Launch suite | 11 of 12. `LaunchRoutingTest` also failed before this work |
| `npm run build` | Passed; existing asset resolution and chunk size warnings remain in output |
| Public Newsroom route inspection | Confirmed `/newsroom`, `/newsroom/{slug}`, and cover route use the public Newsletter controller with `web` middleware |
| Headless Chrome check | No console errors; no horizontal overflow at 390 px on Backend Setup, the article page and the simulation popup. Run responses for the popup were stubbed |

Newsletter tests, type check, regression checks and build were last run after the Generate Real Draft change on 19 December 2026.

## AI Setup and central AI configuration (19 December 2026)

- Newsletter generation AI shows the same status badge and connection details as the image connection, from the last recorded provider answer. Pipeline Readiness follows both connection sections.
- AI Workspace lists Newsletter under AI features, Feature Configuration and guided setup. A model, key, backup or status saved for one stage updates the other. Enabling it there also needs a passed connection test.
- Paid runs use the central backup key and model after a definite rejection, never after an unconfirmed result. A connection test checks only the primary.
- “Simulate Pipeline Run” is now “Generate Draft”. Staff who cannot create drafts keep the old label, because they can only simulate.
- Checks: Newsletter tests 46 of 46; `AiWorkspaceTest` 21 of 24 with the same 3 failures as before; regression `.mjs` failures unchanged; type check and build passed. Inspected in the browser on desktop and at 375 px using a separate test database. No real provider was called.

## File ownership

| Purpose | Files |
| --- | --- |
| Shared agent guidance and this report | `AGENTS.md`, `CLAUDE.md`, `docs/newsletter/README.md`, `docs/newsletter/IMPLEMENTATION_REPORT.md` |
| Newsletter routes and server pages | `routes/application.php`, `app/Http/Controllers/Admin/NewsletterController.php`, `app/Http/Controllers/PublicSite/NewsletterController.php` |
| Shared AI connection and feature registration | `app/Http/Controllers/Admin/AI/AiWorkspaceController.php`, `database/migrations/2026_12_18_000011_register_newsletter_ai_features.php` |
| Admin screens and navigation | `resources/js/components/admin/newsletter/NewsletterStudio.tsx`, `resources/js/pages/admin/NewsletterSetup.tsx`, `NewsletterAiSetup.tsx`, `NewsletterReviewQueue.tsx`, `NewsletterLogs.tsx`, `NewsletterPreview.tsx` in the same directory |
| Public Newsroom | `resources/js/pages/newsletter/Index.tsx`, `resources/js/pages/newsletter/Show.tsx` |
| Pipeline, readiness, estimates and page layout | `app/Domain/Newsletter/`, `app/Support/WorkerHeartbeat.php`, `app/Console/Commands/PrepareNewsletters.php`, `database/migrations/2026_12_19_000001_add_newsletter_page_layout.php` |
| Simulation and real draft popup | `resources/js/components/admin/newsletter/SimulationDialog.tsx`, `api.ts` in the same directory |
| Shared AI and configuration changes | `app/Domain/AI/Providers/OpenAiResponsesProvider.php`, `app/Domain/AI/Services/AiFeatureCatalog.php`, `app/Providers/AppServiceProvider.php`, `config/pm-ai.php`, `config/newsletter.php`, `config/admin-access.php`, `resources/js/lib/application-url.ts` |
| Styling and verification | `resources/css/pm-newsletter.css`, `tests/Feature/Admin/NewsletterTest.php`, `tests/Regression/newsletterPipeline.test.mjs`, `docs/newsletter/PROTOTYPE_COVERAGE_AUDIT.md` |

No file was staged, committed, or pushed as part of this work.

`AGENTS.md` and `CLAUDE.md` are ignored by the repository's `.gitignore` (`/AGENTS.md` and `/CLAUDE.md`). Their rewritten contents exist in this workspace, but ordinary Git status and commits will not include them unless the repository's ignore policy is changed or they are explicitly force added. The ignore policy was left unchanged.

### Live draft progress and summary figures (2026-12-19)

- The popup shows the step in progress with a spinner, adds tokens after every AI call, scrolls to the newest step, and keeps its token total pinned. The result stays for five seconds before the Review Queue opens. Closing and reopening the popup keeps the progress.
- The summary card refreshes whenever a draft uses tokens or ends. It adds Tokens This Month and Last Article / Current Draft, shows small spend with four decimals, and says which stage is measured and which is calculated.
- Tokens of unusable but metered answers now count toward the run. Article averages use finished runs only.
- Checked in a browser on a separate SQLite database with a scripted provider (one rewrite, then success), desktop and 375px. No real provider was called. Queue workers must be restarted to load the pipeline change.

### Newsroom replaces Insights (2026-12-19)

- `INSIGHTS_ENABLED` defaults to off. Public Insights URLs redirect to `/newsroom`, admin ones to `/admin/newsletter`; the schedules, jobs, weekly email and `trend_draft` AI requests stop. No Insights data was deleted.
- Newsroom takes the Insights place in the guest and member menus, homepage banner, footer, Explore AI, coming soon page, page visibility and the `trends` plan entitlement (shown as “Newsroom”).
- Weekly digest subscribers are kept but receive nothing; Newsletter never sends email. Former article links open the Newsroom list, because the two stores share no articles.
- Checked in a browser: guest pages on local data, and member (desktop and 375px) and admin pages on a separate SQLite database.
- Tests: `tests/Feature/Trends/InsightsRetiredTest.php`, `tests/Regression/insightsReplacedByNewsroom.test.mjs`. Queue workers must be restarted to load the job changes.

## Design guideline alignment (2026-12-19)

- The Newsletter studio and public Newsroom list now use the central design guideline tokens. The AI-arranged article page is unchanged.
- The Newsroom list uses the shared public banner and breadcrumb for guests and members.
- Editors can select every reference in the Review Queue. The previous limit of three is removed from the editor, validation and storage; an article still needs at least one.
- Prototype labels are now sentence case, as the guideline requires, so they differ in casing from the supplied screenshots.
