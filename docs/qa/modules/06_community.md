# 06. Community

**Tracker module:** Community  
**Task count:** 33 (P0: 30; P1: 3; P2: 0)  
**Tracker owner(s):** Pritha  
**Execution phases:** 1. Pre-release: 30; 3. Staging / next: 3

## Business logic and expected system behavior

The Community domain includes posts, topics, comments/replies, reactions, follows, saves, polls, media, anonymous mode and moderation. Post publication is owner-linked. The publish action marks anonymous submissions as pending review; approved/non-anonymous public posts can publish immediately according to the selected visibility. Members-only and anonymous media use protected storage/delivery paths; public media can use the public disk. Reactions are stored per member and post/comment, and feed queries derive viewer state and counts. Ownership must be enforced server-side, not just hidden in the UI.

## QA scope and release boundary

30 P0 tasks are pre-release; three P1 tasks are staging/next. Free members receive approved non-AI community functions. Do not infer that anonymous posting is enabled for Free: the default access matrix has its Free anonymous option off unless a published matrix says otherwise.

## Code locations to inspect

- `app/Http/Controllers/Community/PostController.php`
- `app/Http/Controllers/Community/PostInteractionController.php`
- `app/Http/Controllers/Community/PostManagementController.php`
- `app/Domain/Community/Actions/PublishPost.php`
- `app/Domain/Community/Actions/ReactToPost.php`
- `app/Domain/Community/Actions/ReactToComment.php`
- `app/Domain/Community/Queries/FeedQuery.php`
- `app/Domain/Community/Queries/PostReactionSummary.php`
- `app/Domain/Community/Media/CommunityImageVariants.php`
- `app/Domain/Community/Services/PostCheckPolicy.php`
- `app/Models/Post.php`
- `app/Models/Comment.php`
- `app/Models/PostReaction.php`
- `app/Models/ScenarioResponse.php`

## Existing automated tests to inspect first

- `tests/Feature/Community/CommunityComposerTest.php`
- `tests/Feature/Community/EngagementImplementationTest.php`
- `tests/Feature/Community/PersonalFeedScopesTest.php`
- `tests/Feature/Community/PostReactionRosterTest.php`
- `tests/Feature/Community/CommunityImageVariantsTest.php`
- `tests/Feature/Community/CommunityReportWorkflowTest.php`
- `tests/Feature/Community/MemberContentDeletionTest.php`

## Module-specific execution notes

Use two synthetic member accounts for owner tests. Verify both read and write authorization on the server. Test each visibility and anonymity combination separately, including media access after logout and direct URL access. Do not delete or edit another member's real content.

## Task-by-task QA checklist

For each row, preserve the tracker ID and wording. The procedure below is a QA plan, not a statement that the task is already implemented. Before marking Pass, Claude Code must identify the actual route/controller/component/test that proves the behavior in this archive. If a P1/P2 task is future implementation work, keep it Deferred/Not Ready until the phase is authorized and the feature exists.

### COM-001 — Check feed list layout

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Posts render in chronological order

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Posts render in chronological order

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-002 — Check post detail layout

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Selected post opens correctly

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Selected post opens correctly

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-003 — Test feed pagination

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Next page adds posts without duplicates

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Next page adds posts without duplicates

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-004 — Test feed empty state

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** No dummy content is shown

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** No dummy content is shown

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-005 — Test post image display

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Uploaded image renders

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Uploaded image renders

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-006 — Test broken media state

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Missing media does not break feed

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Missing media does not break feed

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-007 — Check mobile feed layout

- **Work type:** Frontend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Cards fit phone width

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Cards fit phone width

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-008 — Test create text post

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** New post appears after refresh

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** New post appears after refresh

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-009 — Test create image post if enabled

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Valid image is attached

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Valid image is attached

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-010 — Test edit own post

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Edited text persists

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Edited text persists

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-011 — Test delete own post

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Deleted post disappears

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** Deleted post disappears

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-012 — Test add comment

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Comment appears on correct post

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Comment appears on correct post

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-013 — Test edit own comment

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Edited comment persists

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Edited comment persists

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-014 — Test delete own comment

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Deleted comment disappears

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** Deleted comment disappears

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-015 — Test reaction if enabled

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Reaction count updates

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Reaction count updates

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-016 — Test remove reaction if enabled

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Reaction count decreases

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** Reaction count decreases

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-017 — Test duplicate submission

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Repeated click creates one post

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Repeated click creates one post

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-018 — Test post validation

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Invalid or empty post is rejected

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Invalid or empty post is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-019 — Test comment validation

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Invalid or empty comment is rejected

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Invalid or empty comment is rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-020 — Test guest feed visibility

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Public visibility matches approved policy

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Public visibility matches approved policy

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-021 — Test Free member permissions

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Free member can post and comment

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Free member can post and comment

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-022 — Test cross-user post edit denial

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Unauthorized edit fails

**QA procedure**
1. Inspect the relevant current implementation and existing tests.
2. Run the check in an isolated environment with synthetic accounts/data.
3. Verify the exact tracker acceptance criterion and at least one relevant negative case.
4. Attach sanitized evidence and record Pass, Fail, Blocked, Deferred or approved N/A.

**Acceptance criteria:** Unauthorized edit fails

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-023 — Test cross-user comment delete denial

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Unauthorized delete fails

**QA procedure**
1. Read the exact target ID list and its approval record. If any ID, relationship or approval is missing, stop and mark Blocked.
2. Use a read-only preview/count query in staging and inspect dependent records before mutation.
3. Apply the approved operation only to the listed IDs in staging; preserve a rollback path and record before/after counts.
4. Verify unrelated/genuine records remain accessible and the removed/archived item is absent from public/member routes and search results as applicable.

**Acceptance criteria:** Unauthorized delete fails

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-024 — Test report post if enabled

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Report reaches moderation process

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Report reaches moderation process

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-025 — Verify moderation queue or manual process

- **Work type:** Admin  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Admin can review reported item

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Admin can review reported item

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-026 — Verify hide inappropriate post

- **Work type:** Admin  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Hidden post disappears from public feed

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Hidden post disappears from public feed

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-027 — Verify restrict abusive account

- **Work type:** Admin  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Restricted account cannot abuse feed

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Restricted account cannot abuse feed

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-028 — Verify moderation audit trail

- **Work type:** QA  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Action and actor are recorded

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Action and actor are recorded

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-029 — Check post submission rate limit

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Excess posts are rejected

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Excess posts are rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-030 — Check comment submission rate limit

- **Work type:** Backend  
- **Priority / phase:** P0 / 1. Pre-release  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** 2026-12-25  
- **What this check must prove:** Excess comments are rejected

**QA procedure**
1. Inspect the current route/controller/service/configuration and the existing automated tests before running a new check.
2. Compare the live implementation and resolved test/staging configuration with the tracker acceptance statement; note exact route names, source locations and feature flags.
3. Exercise one safe positive case and one relevant negative/unauthorized case in the isolated test or staging environment.
4. Attach a concise sanitized evidence record and mark Pass only when the acceptance statement is demonstrated; otherwise log the gap as Fail or Blocked.

**Acceptance criteria:** Excess comments are rejected

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-031 — Test comment notification if enabled

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Correct recipient receives notification

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Correct recipient receives notification

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-032 — Test notification link if enabled

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Link opens relevant post

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Link opens relevant post

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

### COM-033 — Test notification read state if enabled

- **Work type:** QA  
- **Priority / phase:** P1 / 3. Staging / next  
- **Owner:** Pritha  
- **Tracker status at upload:** Open  
- **Target date:** Not set in this row  
- **What this check must prove:** Read state persists after refresh

**QA procedure**
1. First determine whether the item is an implemented feature or a future development task. For P1/P2 work not yet authorized, mark Not Ready/Deferred; do not implement it during this QA pass.
2. For implemented work, exercise the main happy path with synthetic data and verify the saved server-side state after refresh/reload.
3. Exercise invalid input, unauthorized access, duplicate submission, retry/timeout or boundary conditions that apply to the feature.
4. Verify the exact tracker acceptance statement, attach test output/screenshot or a sanitized record, and log any defect separately.

**Acceptance criteria:** Read state persists after refresh

**Evidence to attach:** test name/command and result; route or UI location; synthetic persona/data identifier; sanitized screenshot/API assertion/log excerpt; and any relevant PR/commit or issue reference. Do not attach secrets, real personal data, production dumps or private CV content.

**Result:** `Not Run` (change only after execution)  
**Defect / blocker:** `[none yet / issue ID / blocker reason]`

## Module exit criteria

- Every task in this module has a recorded result and evidence, or an explicit Blocked/Deferred/approved N/A reason.
- Every P0 phase-1 failure has an owner and a safe corrective action; unresolved release-blocking failures are not waived by Claude Code.
- No phase-2 production check is executed before explicit go/no-go approval.
- Evidence links and current status are copied back to the source workbook without changing tracker IDs or acceptance wording.
