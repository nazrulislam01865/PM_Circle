# Newsletter AI Studio — Prototype Coverage Audit

Claude must maintain this matrix throughout audit, implementation, and QA. Status values: `Not started`, `Audited`, `Implemented`, `Partial`, `Blocked`, `Verified`. Every non-`Not started` status must include evidence in the final column. Do not mark a visual or backend behavior verified without evidence from the live working tree.

## A. Reference-to-screen coverage

| Ref | Screen / region | Required content and states | Visual | Copy/fields | Interaction | Backend/data | Responsive | Evidence / blocker |
|---|---|---|---|---|---|---|---|---|
| 01 | Backend Setup — Stage 1 Auto | Mode cards, weekly schedule, days, time slots, timezone, caps, dedupe toggle, footer and summary | Verified | Verified | Verified | Verified | Verified | `qa/desk-1-auto.png`, `qa/mob-1-auto.png`, `qa/tab-1-auto.png`; settings, schedule and permission tests |
| 02 | Duplicate Stage 1 Auto screenshot | Retain duplicate reference; confirm same state is matched | Verified | Verified | N/A | N/A | Verified | Byte-for-byte the same state as 01 |
| 03 | Backend Setup — Stage 1 Manual | Manual card, topic/headline, focus angle, Generate Draft to Review Queue, shared caps | Verified | Verified | Verified | Verified | Verified | `qa/desk-2-manual.png`; `test_manual_draft_goes_to_review_and_a_repeated_submit_starts_one_run`. The provider is faked in tests |
| 04 | Backend Setup — Stage 2 | Core topics/add, audiences, regions, rotation, freshness, source diversity | Verified | Verified | Verified | Verified | Verified | `qa/desk-3-topics.png`; settings round-trip and rotation tests |
| 05 | Backend Setup — Stage 3 | Cooldown, exact+semantic dedupe, breaking update, safety exclusions, fallback policies, confidence gate | Verified | Verified | Verified | Verified | Verified | `qa/desk-4-dedupe.png`, `qa/mob-4-dedupe.png`, `qa/dark-4-dedupe.png`; dedupe, breaking, fallback and gate tests |
| 06 | Backend Setup — Stage 4 | Word range, headline length, SEO/URL toggles, hero styles, visual fallback, two-stage tokens, retries, monthly cap | Verified | Verified | Verified | Verified | Verified | `qa/desk-5-quality.png`, `qa/mob-5-quality.png`; retry, monthly cap and cover tests |
| 01–06 | Shared Studio shell and summary | Studio brand/nav, uptime/fallback state, simulate action, progress, summary rows, token/cost estimates | Verified | Verified | Verified | Verified | Verified | Uptime, tokens and cost come from recorded runs and prices; with no runs it says "No runs yet" |
| 07 | Review Queue — article list | Queued & Recent Articles, server-derived count, status badges, confidence, headline/topic/time, selected card, loading/empty/error | Verified | Verified | Verified | Verified | Verified | `qa/07-review-queue.png`, `qa/07-review-phone.png`; `test_queue_lists_every_status_with_real_badges_and_render_stores_nothing`. "Ready / Published" is shown as "Ready / Scheduled": the article is not live yet |
| 07 | Review Queue — editor actions | Status/confidence, Save Draft, Preview, Approve & Publish, revision conflict and confirmation | Verified | Verified | Verified | Verified | Verified | `qa/07-state-{validation,unsaved,conflict,approve,preview-mobile}.png`; lifecycle, published-draft and override tests. Added beyond the reference: schedule option, Reject, Unpublish / Cancel Schedule |
| 07 | Review Queue — hero visual | 16:9 visual, no text/logos, Regenerate Editorial Visual, Test Fallback Cover, failure state | Verified | Verified | Verified | Partial | Verified | `qa/07-state-fallback.png`; `test_fallback_test_changes_nothing_and_regeneration_keeps_the_current_image`. Queueing, failure and fallback are tested. A real image was never generated: provider not enabled |
| 07 | Review Queue — editorial fields | Topic badge, headline + character count, standfirst, 3 takeaways, body with blank-line paragraphs | Verified | Verified | Verified | Verified | Verified | `qa/07-state-validation.png`; field validation test. Body text uses Inter, not the serif in the reference, as instructed |
| 07 | Review Queue — SEO/sources | SEO slug, meta description, verified live URL attribution/domain/freshness | Verified | Verified | Verified | Verified | Verified | "Verified Editorial Signal" appears only after the server opened the page, with the check time; otherwise "Not Verified Yet" or "Could Not Be Verified" |
| 08 | Live Preview toolbar | Insights Feed / Article Detail View and Desktop / Mobile (390px) toggles | Verified | Verified | Verified | Verified | Verified | `qa/08-live-preview-desktop.png`, `qa/08-live-preview-390.png`; canvas measured at 390px |
| 08 | Live Preview feed | Masthead, date/timezone, featured lead, category/headline/standfirst/source, Read full story | Verified | Verified | Verified | Verified | Verified | `qa/08-live-preview-desktop.png`. Inter headline instead of serif |
| 08 | Live Preview published grid | Published Insights & Intelligence, 2-column desktop cards, image/title/meta/summary/engagement/read link | Verified | Verified | Verified | Partial | Verified | Only published articles appear. Like and comment counts show "–": the preview does not read the saved engagement yet |
| 08 | Live Preview detail mode | Actual full article detail using existing public detail pattern; private draft preview | Verified | Verified | Verified | Verified | Verified | `qa/08-article-detail.png`; uses the same article component as the public page. No reference image, composition inferred |
| 09 | Simulation modal — initial | Modal title/description, 4 scenarios, selection, close, Run Simulation, Live Tokens 0 | Verified | Verified | Verified | Verified | Verified | `qa/09-simulation-initial.png`; arrow keys, focus trap, Escape and focus return checked |
| 10 | Simulation — Image API Timeout | 5 stage/result rows, timeout warning, fallback cover result, tokens | Verified | Verified | Verified | Verified | Verified | `qa/10-simulation-image-timeout.png`; scenario tests with the fallback on and off |
| 11 | Simulation — No Fresh News | Empty fresh source result, configured Step 3 fallback, stage rows, tokens | Verified | Verified | Verified | Verified | Verified | `qa/11-simulation-no-fresh-news.png`; scenario tests for all three Step 3 policies |
| 12 | Simulation — Normal Fresh News | Fresh scan, cooldown/safety, Stage 2 write, 16:9 visual, confidence gate, tokens | Verified | Verified | Verified | Verified | Verified | `qa/12-simulation-fresh-news.png`, `qa/12-simulation-phone.png` |
| N/A | Simulation — Duplicate News outcome | Duplicate is not republished; actual pivot or configured fallback/skip shown | Verified | Verified | Verified | Verified | Verified | `qa/12b-simulation-duplicate.png`. The match score is calculated by the real dedupe rule, not copied from the card. No reference image |
| N/A | Memory & Logs | Actual pipeline run history, dedupe memory, status, filters, timestamps, simulation/production separation | Verified | Verified | Verified | Verified | Verified | `qa/memory-logs.png`; `test_logs_filter_runs_and_memory`. No reference image, composition inferred |
| N/A | Copy/domain boundary | Feature is Newsletter; preserve screenshot-visible copy; existing Insights/Newsroom untouched | Verified | Verified | N/A | Verified | N/A | Regression test asserts no Insights imports; visible prototype copy kept |
| N/A | Regression | Admin shell, global theme/font, other admin pages and Insights/Newsroom unaffected | Verified | Verified | Verified | Verified | Verified | Five Insights admin pages return 200 with no Newsletter markup; Insights article count asserted unchanged; full suites fail only where the baseline did |

## B. Architecture decisions (complete during audit)

| Capability | Canonical existing owner and exact path | Decision: reuse / extend / new | Reason, gap and tests |
|---|---|---|---|
| Newsletter settings | `app/Domain/AI/Services/AiAdminAccess.php` (audit) | New | `NewsletterSettings` with a version check. No existing owner |
| Schedule / queue execution | `routes/console.php`, database queue | Extend | `newsletter:prepare` every minute and `RunNewsletterPipeline`; one run per slot |
| AI provider calls | `app/Domain/AI/Services/AiExecutionService.php` | Reuse | Two features, `newsletter_scan` and `newsletter_write` |
| Token usage / cost accounting | `app/Domain/AI/Services/AiBudgetService.php` | Extend | Adds a Newsletter monthly scope |
| Article / draft / revision persistence | `trend_articles` belongs to Insights | New | `newsletter_issues`, `newsletter_issue_versions`. Edits of a live article wait in a version until approved |
| Review and approval | Insights review belongs to Insights | New | `NewsletterReview`: revision check, role check, validation, audit |
| Publication / campaign delivery | `InsightWeekly` has different semantics | New | Website page only. No email or campaign delivery |
| Image generation and fallback | Shared image provider services | Reuse | `GenerateNewsletterCover`; bundled SVG fallback covers |
| Dedupe / cooldown memory | None | New | `NewsletterDedupe`, read from stored issues |
| Safety exclusions | Shared AI moderation | Extend | Adds configured exclusions; checked again at approval |
| Simulation / dry-run adapters | None | New | `NewsletterSimulation` runs sample headlines through the real rules; token figures are estimates |
| Audit logs / monitoring | `ai_audit_events`, notifications | Reuse | Plus `newsletter_runs` for run history |

## C. Implementation file inventory (Claude fills exact paths)

| Layer | Existing owner(s) | New/changed paths and purpose | Status / evidence |
|---|---|---|---|
| Routes + middleware/policies | `routes/application.php`, `config/admin-access.php` | 20 admin routes, all mapped and individually rate limited | Implemented |
| Inertia pages | — | `resources/js/pages/admin/Newsletter{Setup,ReviewQueue,Preview,Logs}.tsx`, `resources/js/pages/newsletter/Show.tsx` | Implemented |
| Feature components | `components/ui/dialog.tsx` | `resources/js/components/admin/newsletter/*` | Implemented |
| Shared Studio shell | `AdminLayout.tsx` | `NewsletterStudio.tsx`, inside the unchanged header and sidebar | Implemented |
| Scoped styles | `pm-design-tokens.css` | `resources/css/pm-newsletter.css` | Implemented |
| Controller / request validation | — | `Admin/NewsletterController.php`, `PublicSite/NewsletterController.php`, `SaveNewsletterSettingsRequest.php` | Implemented |
| Domain service | — | `app/Domain/Newsletter/Services/*` | Implemented |
| Models / migrations | — | Two migrations, already run on the development database. None added in this phase | Implemented |
| Jobs / scheduler | `routes/console.php` | `app/Domain/Newsletter/Jobs/*`, `PrepareNewsletters.php` | Implemented |
| AI / token usage | `AiBudgetService`, `AiFeatureCatalog` | Extended for the two Newsletter features | Implemented |
| Email / publish | — | Website publishing only; no email code | Implemented |
| Tests | — | `tests/Feature/Admin/NewsletterTest.php`, `tests/Regression/newsletterPipeline.test.mjs` | Implemented |

## D. Verification evidence

| Check | Exact command / route / viewport | Result | Evidence path or failure |
|---|---|---|---|
| Git state before edits | `git status --short --branch` | Recorded at session start | User changes present and left alone |
| Frontend static check | `npm run check` | Run on Newsletter files: 0 errors, 3 warnings | The project-wide check already failed before this work |
| TypeScript | `npm run types:check` | Pass |  |
| PHP lint | `composer lint:check` | Pass on Newsletter files | Project-wide already failed before this work |
| PHP static analysis | `composer types:check` | 231 findings on Newsletter files | Untyped query rows and array shapes; not clean. See note below |
| Focused Newsletter tests | Record exact command | 32 PHP tests pass (466 assertions); 4 Node tests pass | `php artisan test tests/Feature/Admin/NewsletterTest.php` |
| Full test suite | `php artisan test` or `composer ci:check` | PHP 861 run, 778 pass, 77 fail. Node files 151 pass, 188 fail | Exactly the failures recorded before the Newsletter work |
| Production build | `npm run build` | Pass |  |
| Browser console/errors | Record browser + route | No unexpected errors | Headless Chromium; only the 4xx/5xx responses provoked by the checks |
| Ref 01–06 comparisons | Matching desktop viewport | Compared | `qa/desk-*.png` at 1600x1000 |
| Ref 07 Review Queue | Matching desktop viewport | Compared | `qa/07-review-queue.png`; also at 2300 wide, where the studio column matches the reference width |
| Ref 08 Feed preview | Matching desktop viewport | Compared | `qa/08-live-preview-desktop.png` |
| Mobile 390px preview | Live Preview toolbar | Pass | `qa/08-live-preview-390.png` |
| Ref 09 initial simulation | Matching modal viewport | Compared | `qa/09-*.png`, dialog 512px wide |
| Ref 10 timeout scenario | Matching modal viewport | Compared | `qa/10-*.png` |
| Ref 11 no-fresh scenario | Matching modal viewport | Compared | `qa/11-*.png` |
| Ref 12 normal scenario | Matching modal viewport | Compared | `qa/12-*.png` |
| Duplicate scenario | Simulation state | Pass | `qa/12b-*.png` |
| Article detail preview | Preview state | Pass | `qa/08-article-detail.png` |
| Queue save/preview/approve | Functional browser/API tests | 26 of 26 browser checks pass | `qa/07-state-*.png` |
| Simulation side-effect safety | Assert no send/publish/subscriber mutation | Pass | `test_every_simulation_scenario_is_a_dry_run`: no AI call, request, email, job, article or source change; only a dry-run log row |
| Theme/font control regression | Existing user settings | Dark mode checked | `qa/07-review-dark.png`. The font-size control itself was not exercised |
| Existing Insights regression | Relevant routes/tests unchanged | Pass | Five admin pages opened in the browser |
| Git state after edits | `git status --short --branch` | Nothing staged or committed |  |

## E. Status rules

- `Audited`: exact live code path inspected; include path and finding.
- `Implemented`: code exists but does not imply visual or behavioral verification.
- `Verified`: browser/test evidence proves the stated requirement.
- `Partial`: some fields/states/actions remain.
- `Blocked`: specific backend, credential, authorization, or product blocker documented.
- Never mark simulation fixture output as real provider output or a dry-run as a real publication.

## F. QA conditions, known differences and blockers (19 December 2026)

Browser checks ran on an isolated SQLite copy with fixture articles and no provider keys, so counts and titles in `qa/` are fixtures. The seven admin page and filter variants were also opened on PostgreSQL inside a transaction that was rolled back.

Deliberate differences from the references:

- Inter is used for headlines and body, not the serif shown in 07 and 08.
- Simulation results carry a "Simulation" label and "(simulated)". Token figures follow the current estimates, so they differ from the images; free rule checks show +0.
- The scenario cards keep the prototype wording, including "84% match" and "0% fail". The results show the calculated values.
- Uptime and fail rate are calculated from recorded runs and are not fixed at 100% and 0%.

Not verified, or blocked:

- Real AI writing, feed reading and image generation have never run. `NEWSLETTER_ENABLED` is off and the AI features are disabled.
- Like and comment counts in the Live Preview feed are not connected to the `newsletter_reactions` and `newsletter_comments` tables yet.
- Some sites refuse automated page checks (pmi.org did during QA). Publishing then needs the reviewer's confirmation.
- PHPStan is not clean on the Newsletter files: 231 findings, of which 215 are untyped database rows, arrays or collections. The other 16 were read one by one. Two could have been logic errors (`$draft` possibly undefined and `int|string + 1` in `NewsletterPipeline.php`); both are false alarms, because retries are validated as 0 to 3 and the list has numeric keys.

## G. Revised Newsletter navigation and AI setup (19 December 2026)

The later user direction replaces the Live Preview top-level tab with a public Newsroom list and detail flow, and adds an AI Setup tab. This remains within the Newsletter namespace; the existing Insights feature is untouched. The global project header and breadcrumb replace the duplicate studio header.

| Screen or field | Source and persistence | Current verification |
|---|---|---|
| AI Setup: one provider, model and API credential for both stages | Shared AI Workspace route for `newsletter_write`; save also updates `newsletter_scan` in the same transaction | Save synchronization test passes; browser visual check pending |
| AI Setup: image provider, model, credential, aspect ratio and dimensions | Shared editorial image connection used by Newsletter cover job | Existing connection control reused; browser visual check pending |
| AI Setup: model price, feature enabled state, credential test | Existing AI Management and AI Workspace records | Server readiness checked before production run; Test connection sends one small paid request and must succeed before newsletter AI can be switched on |
| Public Newsroom list `/newsroom` | Published `newsletter_issues`, paginated on the server | Route test passes; browser visual check pending |
| Public Newsroom detail `/newsroom/{slug}` | Published issue by slug, using saved article content | Route test passes; drafts return 404; browser visual check pending |
| Private draft preview | Existing review editor route | Retained separately from Newsroom |

Reference images for the revised Newsroom use the visual structure of the supplied feed and article detail screenshots. Prototype sample titles, counts, claims and discussions are not inserted into production data. Their UI is rendered from actual published Newsletter issues.

The AI operation selector is absent because the Newsletter AI Setup offers one connection. The public Newsroom keeps the application's existing public header. Its article detail shows saved reactions, bookmarks and discussion through the shared Insights components, stored in separate Newsletter tables. The admin queue's oversized blank area came from a stretched grid row and was corrected. New screenshot evidence is pending because the browser inspection tool was unavailable in this session.
