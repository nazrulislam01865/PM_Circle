# Interview feedback and shared usage credits

The practice screen no longer displays a fixed-credit notice or character counter. Typed and dictated answers have no interview-specific length cap; blank answers still require Skip. The existing HTTP, provider context/payload, global budget and wallet reservation safeguards remain. No text is silently truncated by the interview editor.

The existing `interview_answer_review` tariff is now the credits per 1,000 generation tokens (default 1), using the same integer rounding policy as resume writing suggestions. Existing administrator-configured rates are preserved. A conservative hold is calculated from the server-owned saved answer/context, prompt, mandatory instructions and configured maximum output. The central ledger charges ceil((generation input + output tokens) * rate / 1000), at most the reserved amount. Any overrun is absorbed by the platform; separate safety checks remain provider costs, not member credits. Failure and unknown-provider reconciliation policies are unchanged. In-flight legacy requests without the new rate snapshot keep their original pricing. No new credit wallet, grants, or database migration.

Feedback uses the existing progress bars, a compact score summary, visible strengths and improvements, and expandable evidence and suggested outline. The mandatory evaluation instructions request concise, learner-directed and specific feedback. Existing scoring and historical records are preserved.

Deploy backend and frontend together; rebuild assets and restart workers. Reload any open interview page before submitting. Review the existing interview rate under AI Usage Management. Tests: `php artisan test --filter=InterviewAiReviewTest`; `node --test tests/Regression/interviewUsagePricing.test.mjs`.
