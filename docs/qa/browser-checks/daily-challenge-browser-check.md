# Daily Challenge — manual browser verification checklist

**Applies to:** DC-004–DC-014, DC-021–DC-024, DC-025–DC-026, DC-028–DC-030, DC-032–DC-033, DC-038 and visual portions of DC-006/DC-007/DC-009/DC-010.  
**Status:** Checklist only — no browser test has been executed by preparing this document.  
**Environment:** Dedicated staging or local environment with synthetic fixtures. Never use production for exploratory writes.

## 1. Before opening the browser

- [ ] Confirm Git branch/commit and preserve existing working-tree changes.
- [ ] Confirm the staging/local base URL and whether `COMING_SOON_ENABLED` mounts application routes under `/home`.
- [ ] Resolve route names from Laravel rather than guessing URL prefixes:

```bash
php artisan route:list --name=daily-challenge
php artisan route:list --name=scenarios
php artisan route:list --name=ai.requests
```

- [ ] Confirm the admin test account has `ai.manage_editorial`; confirm the member test accounts are active, verified, onboarded and synthetic.
- [ ] Confirm DB, queue, cache and storage are isolated. Review provider configuration without printing secret values.
- [ ] Set the review provider to a fake/stub or an approved sandbox. Do not send a real AI request or incur a charge during browser checks.
- [ ] Prepare: `qa-admin`, `qa-free-a`, `qa-free-b`, and `qa-guest`; one current published challenge, one past closed challenge, one draft and one retryable failed draft.
- [ ] Record browser name/version and deployment commit. Keep test time in both UTC and `Asia/Dhaka` when testing dates.

## 2. Admin workspace — settings and generation

Open the admin Daily Challenge workspace using the named route `admin.ai.daily-challenge.workspace` and the appropriate `section`/`tab` query parameters.

### DC-001 — Topic configuration

- [ ] Sign in as `qa-admin` and open Setup → Content.
- [ ] Verify the configured topics/keywords are the approved list; check case-insensitive duplicate topics and blank lines are normalized as expected.
- [ ] Save a valid change, reload, and confirm the saved values remain.
- [ ] Attempt to save with no topic and no keyword, or with a topic longer than the server limit; verify the inline validation appears and the old saved settings remain intact.
- [ ] Confirm the selected values correspond to active master-data options where master data is used.

### DC-002 — Difficulty configuration

- [ ] Verify Beginner, Intermediate and Advanced are the only configured difficulty levels.
- [ ] Confirm the difficulty percentage weights total 100.
- [ ] Try a total below and above 100; the server must reject the save and show the validation message.
- [ ] Reload after a valid save and verify persisted percentages.

### DC-003 — Scenario format

- [ ] Open Setup → Template and Assessment.
- [ ] Check title, summary, situation, learner question, facts, tags/takeaway and rubric instructions are populated and understandable.
- [ ] Check the fixed rubric contains 2–5 criteria totalling exactly 10 points.
- [ ] Try an invalid rubric total; save must be blocked.
- [ ] Confirm no secrets, internal prompt credentials or unpublished rubric internals are visible to member-facing users.

### DC-004 — Generated preview

- [ ] Use the workspace's Test Generation path with an approved fake or no-bill sandbox.
- [ ] Submit one preview request and confirm the result appears as a draft/run record in the admin workspace.
- [ ] Confirm the draft status and generated content are visible to admin, not to a guest/member before publication.
- [ ] Verify refresh does not create another draft or model call.

### DC-005 — Draft editing

- [ ] Open the generated draft in the review screen.
- [ ] Change one title/content field and one rubric field while preserving a 10-point total.
- [ ] Save and reload; confirm the changes persist.
- [ ] Recheck the preview and ensure fields not edited were not unexpectedly overwritten.

### DC-006 — Publication date

- [ ] Assign a synthetic future Dhaka date/time in the isolated environment.
- [ ] Confirm admin sees the selected date and timezone consistently.
- [ ] Publish using the approved workflow for the test fixture.
- [ ] Verify the member-facing date slot and the underlying `daily_slot` correspond to the chosen Dhaka date.
- [ ] Verify publication is not visible before the configured publication instant.

### DC-007 — Archive item

- [ ] Open the Published list and locate a past approved/closed fixture.
- [ ] Confirm title, date, status and content are accessible to the intended audience.
- [ ] Open its member-facing detail page directly.
- [ ] Do not infer that an archived challenge is eligible for AI evaluation; that is DC-039 and awaits Aminul's decision.

### DC-008 — Failed generation retry

- [ ] Open the dedicated retryable failed draft fixture.
- [ ] Trigger one supported retry using fake/sandbox provider configuration.
- [ ] Refresh and confirm at most one valid draft is created for the target slot.
- [ ] Inspect the Admin run history and verify attempt status; do not repeat retries on unrelated or real content.

## 3. Member challenge reader and answer submission

Use `qa-free-a` and `qa-guest` in separate browser profiles to avoid shared cookies. Open routes by named route or link from the app.

### DC-009 — Today's challenge

- [ ] Open the Daily Challenge index as a member and as a guest.
- [ ] Confirm the selected challenge is assigned to today's `Asia/Dhaka` calendar date.
- [ ] Confirm the visible “today” marker/date is not based on the browser's local timezone.
- [ ] For a controlled boundary run, use a fixed test clock immediately before and after 00:00 Dhaka; do not alter the staging server clock.

### DC-010 — Challenge archive

- [ ] Open the archive/history list.
- [ ] Confirm past approved published/closed challenges appear with expected date grouping/order.
- [ ] Confirm draft, failed and unapproved content does not appear in the member archive.
- [ ] Open at least one past detail page and verify content remains readable.

### DC-011 — Answer saves to selected challenge

- [ ] Sign in as `qa-free-a` and open a chosen current challenge.
- [ ] Enter unique synthetic answer text and submit.
- [ ] Refresh the page and verify the answer is associated with the selected challenge and the current member.
- [ ] Confirm the same member cannot accidentally create duplicate top-level answers on the same challenge by double-clicking or refreshing.

### DC-012 — Empty answer validation

- [ ] Try to submit empty and whitespace-only text.
- [ ] Use DevTools/network only against the authorized staging site to verify server-side validation also rejects an empty/one-character payload.
- [ ] Confirm no response record was created.

### DC-013 — Pending/loading state

- [ ] Use test-only network throttling or an approved fake response delay.
- [ ] Submit a valid answer once.
- [ ] Verify the form/section exposes a pending/busy state, the submit control cannot be activated repeatedly, and the state clears after completion/error.
- [ ] Confirm the answer is not lost if evaluation is delayed or fails.

### DC-014 — Mobile layout

Test the same detail page at these viewport sizes:

| Viewport | Required checks |
|---|---|
| 390 × 844 | Main phone layout, question, facts, answer box, visibility selector and submit control fit without horizontal scrolling. |
| 360 × 800 | Narrow phone layout; long title/topic labels and form controls do not overflow. |
| 768 × 1024 | Tablet layout and spacing; no clipped controls. |
| 1440 × 900 | Desktop content width, side areas and reading hierarchy. |

- [ ] Capture full-page and focused screenshots.
- [ ] Check browser zoom at 200% and keyboard-only navigation through the answer form.
- [ ] Confirm text remains selectable/readable and buttons are not obscured by the mobile keyboard or sticky UI.

## 4. AI review state, quota UI and privacy

These checks require a published valid rubric and an approved fake/sandbox review provider. Do not switch on a live provider merely to make a button appear.

### DC-021 — Available evaluation count

- [ ] Sign in as an eligible member who has not used today's evaluation.
- [ ] Open a current Daily Challenge detail page.
- [ ] Inspect Inertia page props and visible UI for a remaining/available evaluation count.
- [ ] Expected product behavior: the eligible member sees one evaluation available (or an equally clear availability state).
- [ ] Current repository source appears to provide only the boolean `reviewAvailable`, not a count. Record the discrepancy instead of marking Pass based only on “Submit for AI feedback”.

### DC-022 — Limit reached message

- [ ] Use a dedicated synthetic member whose daily evaluation quota is already consumed.
- [ ] Reload the challenge page.
- [ ] Verify a clear daily-limit message appears and the UI no longer implies another evaluation can be obtained.
- [ ] Verify the member can still submit an answer on another challenge under the approved participation policy.
- [ ] Current repository source appears to have no explicit quota count/state prop and displays generic failed-review copy; record this as a gap if unchanged.

### DC-023 — Score display

- [ ] Complete a successful fake review for `qa-free-a`.
- [ ] Verify the author sees the correct score and `/10` scale.
- [ ] Sign in as `qa-free-b` and open the same challenge; confirm A's private score is not visible.
- [ ] Open as `qa-guest`; confirm private review fields are not included or rendered.

### DC-024 — Feedback display

- [ ] Verify criterion-level feedback, strengths, gaps, next actions and educational disclaimer are readable.
- [ ] Check wrapping of long feedback text on mobile and desktop.
- [ ] Use harmless literal canary text such as `<b>not markup</b>` in synthetic answer data and ensure it is not interpreted as executable HTML.
- [ ] Confirm anonymous/public discussion views do not reveal private AI assessment data.

## 5. End-to-end quota and request-security checks

Use a test DB or isolated staging with fake provider transport. Browser checks alone cannot prove database row locks; use automated integration tests for DC-017/DC-027.

### DC-025/DC-026 — First and second evaluation

- [ ] With `qa-free-a` and an unused Dhaka-day allowance, submit one valid answer on challenge A and observe queued → completed state.
- [ ] Verify one review request and one provider fake call.
- [ ] Submit on challenge B on the same Dhaka day.
- [ ] Verify no second review call starts and the UI presents the daily limit state (currently a UI gap is expected until DC-021/DC-022 are implemented).

### DC-028 — Duplicate request retry

- [ ] Use the same test response/job retry path; do not alter request rows by hand in staging.
- [ ] Verify duplicate delivery returns/reuses the stored request status/result and does not create a second provider request.

### DC-029 — Failed evaluation retry

- [ ] Configure the fake provider to return a terminal failure for one synthetic response.
- [ ] Verify the response itself remains saved.
- [ ] Use the approved audited recovery procedure only; verify a separate recovery attempt can be created and that the old failed request is preserved.
- [ ] Verify ambiguous `provider_status_unknown` is not blindly retried.

### DC-030 — Independent members

- [ ] Consume `qa-free-a`'s allowance.
- [ ] Open a separate session for `qa-free-b` and verify it still has its own allowance.
- [ ] Complete B's review using the fake provider.
- [ ] Confirm B cannot view or modify A's answer, request receipt or private assessment.

### DC-032 — Direct API bypass

- [ ] As `qa-free-a`, submit a controlled test POST to the named `ai.requests.store` route with `feature=daily_challenge_review` and otherwise synthetic/valid-looking fields.
- [ ] Expected: request validation rejects the unsupported feature before provider dispatch; verify no `ai_requests` row/provider call was created.
- [ ] Do not attempt alternate hidden routes or internal service invocation outside the test harness.

### DC-033 — Answer after quota used

- [ ] After `qa-free-a` has consumed the daily review allowance, open a different published challenge and submit a normal answer.
- [ ] Confirm the answer persists even though review is unavailable or denied.
- [ ] Confirm no second AI review call starts.

### DC-038 — Provider outage

- [ ] Keep an already-published challenge available, then disable/fake review provider failure in the isolated environment.
- [ ] Load the challenge index, detail and archive pages.
- [ ] Confirm all published content remains readable and answer submission remains available.
- [ ] Confirm GET/read operations do not create AI requests.

## 6. Required browser evidence

For each browser task, save:

- Task ID(s), deployment commit and staging base URL (do not include secrets).
- Persona label, synthetic challenge slug/ID and answer ID.
- Browser/version and exact viewport dimensions.
- Dhaka date/time and UTC timestamp for DC-009/DC-020/DC-031.
- Screenshot(s) before/after relevant interaction; redact names/emails if any are not synthetic.
- Network status + sanitized response fields where relevant; never include cookies, CSRF/session values, Authorization headers or provider keys.
- DB/request assertion or automated test link for server-side behavior.

## 7. Stop conditions

Stop and mark `Blocked` if the browser points to production or an unknown database/provider, test credentials are not synthetic, the admin role lacks explicit permission, unexpected real AI activity occurs, a challenge/answer belongs to a real member, or the test would require destructive cleanup. Do not deploy, alter global release flags, or change live quota settings as part of browser QA.
