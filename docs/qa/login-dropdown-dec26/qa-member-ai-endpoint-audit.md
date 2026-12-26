# Member AI admission: endpoint audit and integration evidence

Scope: isolated Laravel application and SQLite. Synthetic users/credentials, fixture or queued providers; no production edits, external transfers or paid calls.

| Member operation | Entry and admission |
|---|---|
| PMP explanation and follow-up | Confirmed exam-help endpoint, generic AI request endpoint, and existing PMP conversation all hand off to AiGateway; same member lock/period ledger. The legacy provider is disabled. |
| Lesson chat / course practice feedback | /ai/requests -> AiGateway. A legacy ask_ai request with a course and lesson key is normalized to lesson_ai_assistant. A standalone general Ask AI conversation is distinct. Lesson identity, enrollment and access remain required. |
| Member course recommendations | course_starting_point through the same member gateway. Creating a course as an editor is a separate workspace operation. |
| Daily Challenge | Only the first eligible top-level answer is subject to automatic AI review: QueueDailyChallengeReview -> AiGateway, gated by published settings. The member's saved answer remains if review is unavailable. Nested replies are not automatically scored. |
| Scenario reviews / interview reviews / résumé analysis and rewriting | Existing per-operation entitlements, answer-/document-ownership, consent and tariff requirements remain in place at the gateway. |
| Résumé upload with AI | Both member upload paths pass the member ID into CvExtractionService -> AiDirectUsage, which locks the member and checks the same period policies before budget, credit reservation, or provider I/O. Local non-AI import is separate. |
| Insights & Newsroom authoring, cover generation, admin course authoring | Staff editorial or workspace requests use workspace spending controls and do not consume reader/member allowances. Reading a published article does not call a member AI provider. |

## New completion checks

1. Free PMP: publish access for a Free test member and grant credits separately. The admin route sets a shared one-reply daily exam policy. The confirmed initial explanation is executed by a fake provider, retry returns the same receipt. Follow-up is denied at 429 and wallet and provider count do not change. The named user's override to two allows exactly one more reply; the next generic endpoint call is denied. Exactly two successful calls, displayed tariffs settled, no remaining hold.
2. Free course: a completed recommendation consumes the group's weekly allowance; a legacy lesson request is refused without a credit reservation. Unscoped historic general chat does not consume a course allowance. With that slot free, the lesson request is accepted and a retry of its key reuses the receipt; another new lesson request is denied.
3. Free résumé: a personal monthly 4,000-output-token policy, a previous 1,001-token rewrite, and a 3,000-token maximum for a new extraction. Only 2,999 are available; calling the actual authenticated upload route returns 429, without invoking any provider or creating any financial or request hold. No production CV was used.
4. Separate readout tests check the exam and course UIs display the hard-period-quota error distinctly from a network/provider/wallet error.

Evidence: qa-endpoint-focus.log (3 tests / 42 assertions), qa-endpoint-ui.log (2 JS checks), qa-endpoint-regression.log (broader existing+new suites).
