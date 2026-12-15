# Insights generation and review navigation

Based on PMwaypoint_Full_Updated_Project_Insights_Settings_Publishing.zip.

- Reports -> Generate test report and Setup -> Test Prompt Generation now navigate to the Review & publishing list without a draft ID. Generation initiated from the list stays on the list. Regeneration that creates a new draft from the review page also returns to the list. The existing retry operation for a specific draft is unchanged.
- The list continues using existing polling and idempotent test admission. A pending row updates to a Review & approve clipboard icon once the draft has a saved payload, pending_review status, and no active or unconfirmed report request. The same eligibility is used for the full-page editorial checklist and approval controls.
- Unconfirmed provider requests are not described as actively generating. They use normal idle list polling instead of fast generation polling and require explicit detail refresh after reconciliation. No automatic resend or state mutation has been added.
- Existing backend approval rules, required editorial checks, evidence, quality, originality, scheduling and publication gates remain unchanged. No new query, dependency, migration, or endpoint.

Verification: 26/26 selected Node regression checks (including executable review-state assertions); syntax transpilation passed for four changed TypeScript files. No Laravel runtime, full type-check, browser interaction or live AI provider test performed here. Draft #132 (insufficient eligible sources) and #115 (unconfirmed provider request) cannot be approved from their screenshot states; actual server records have not been accessed.
