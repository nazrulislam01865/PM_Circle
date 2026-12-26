# PMwaypoint member AI controls: endpoint and entitlement QA

Independent source/HTTP audit of the December 26 release candidate.

## Entry points and control scopes

| Feature area | Member control | Provider admission or other behavior |
|---|---|---|
| PMP exam review | Module `exams`; published simulator, review, exam AI and release criteria; `group:pmp` | Exam help, generic request and established follow-up routes use shared AiGateway admission. Explanation + follow-up consume same group allowance. |
| Course AI | Module `courses`; enrolled, entitled lesson and published AI-assistant criteria; `group:course` | Lesson/practice chat and starting-point recommendations use AiGateway. Historical lesson-scoped Ask AI counts towards the group; unrelated generic Ask AI is independent. Existing enrolled lesson access is distinct from permission to browse new courses. |
| Daily Challenge review | Module `daily_challenge`, published Daily Challenge and feedback/history criteria; exact `daily_challenge_review` | QueueDailyChallengeReview calls AiGateway. First eligible top-level response remains auto-reviewed if enabled; additional/nested comments remain discussion. An unavailable review never removes the answer. No member credit tariff for the built-in assessment. |
| Standard scenarios (legacy) | Existing paid admission and published standard-library and shared discussion-page access; `group:scenario` | Historical operations remain separate from scheduled daily assessment. No enablement or activation is performed. New context guard prohibits paying through either legacy alias for assessment of a scheduled Daily Challenge. |
| Résumé Builder | Module `resume`; plan/release AI settings; `group:resume` | Analysis/rewrite use AiGateway. Consented AI extraction uses AiDirectUsage with the same member row lock, period gate, budget and credit ledger, before its HTTP call. Non-AI import remains available under existing access. |
| Interview answer review | Module `interview`; published review and session rules; exact `interview_answer_review` | Shared gateway, owned saved revision and consent required, metered credit charge. |
| General Ask AI | Existing career/course workspace gating, exact `ask_ai` | Authenticated shared gateway; not counted as unrelated course usage. |
| Newsroom and legacy Insights | Member `trends` plan criterion, shared Newsroom module switch | Reading/discussing is not a member AI generation. Staff newsletter/insights generation and admin course-authoring are workspace-budget operations, rejected by the member allowance API and member request API. |

All applicable account-wide, aggregate module and exact-feature policy rows must permit a new admitted request. A member override replaces only the matching scope's inherited Free row, not all independent rules. A policy is a maximum response/output-token count, not access or a credit grant. The existing wallet charges and provider spending policies remain separate; no payment or automated overage is enabled. Pending requests reserve tokens, failed jobs do not count as successful replies, and billed failed-output tokens remain accounted. Historical exact-feature records are not reclassified.

## New protected paths and observed checks

- With synthetically enabled legacy review operations, both legacy HTTP requests for a scheduled daily answer were rejected before creating a request or reserving credits. A personal zero Daily allowance caused a safe failed automatic review while preserving the answer.
- A standard scenario could still use a legacy operation in a synthetic deployment where it existed, while the shared standard-scenario cap blocked its sibling. Published library removal also denied admission. No provider call was attempted.
- Every editorial operation code (including both staff course-authoring operations) was rejected as a member allowance or member request. Non-admin calls to the actual newsletter and Insights draft-generation routes were forbidden.
- Admin module screen mutation with generous personal request policy: PMP, Course AI assistant and recommendations, general Ask AI, résumé and interview generic API requests denied while their modules were disabled. Canonical Daily assessment failed safely. Newsroom/active Insights and /pm-trends public routes obeyed the shared module switch. Profile insights remained independent, and retired Insights mode preserved canonical redirects and data-route 404.
- Free interview exact weekly rule zero denied before wallet reserve or mutation; one personal override admitted the same answered revision once. Duplicate receipt reused instead of charging again.

Evidence: qa-member-boundary.log (9 tests, 162 assertions including retirement regression); qa-member-interview.log (1 test, 13 assertions). Integration tests are synthetic SQLite data; HTTP providers prevented or replaced by fixtures. No production credentials, payments, provider requests or deployed application were used.

The full focused integration across all touched entry points and the previous regression fixtures passed 121 of 124 tests (2,168 assertions). The three non-passing test names already occur in the previous full-release log: inherited interview maximum length, extraction fixture with global AI disabled, and a pre-existing Free member criteria expectation. The focused new cases passed. See qa-member-integrated-regression.json.

Separate editorial preservation run: 6 tests, 153 assertions all passed, checking real mocked Newsroom scan/write/safety contract, scheduled publication, member engagement database writes, editorial daily/monthly spending cap, and Daily Challenge generation/publish workflow. No paid calls were made.

Full PHP comparison (php-regression-comparison.json): 1,151 tests, 1,098 passed, 24,202 assertions, 43 inherited failures, four inherited errors, six skipped tests. Same normalized failure summaries as the 1,146-test previous release; no new failures or errors. Three additional Dhaka rollover tests landed after suite discovery and passed independently (63 assertions).
