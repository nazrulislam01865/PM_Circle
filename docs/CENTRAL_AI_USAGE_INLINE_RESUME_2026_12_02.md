# Central AI usage controls and inline résumé suggestions

## Administration
- AI Management > Usage & limits > AI usage management > Plan credits & limits is the single normal location to configure member monthly allowances. Existing Free/Plus/Pro membership policies, manual grants, shared wallets, ledger reservations and grant history are unchanged.
- Expand Advanced usage limits & credit charges to update an operation's existing per-request credit tariff, additional daily request cap and additional provider USD cap. These are restrictions/charges against the shared allocation, not individual credit wallets. Blank optional caps rely on the shared credit balance and applicable plan/global/credential safeguards. Existing configured values are preserved unless explicitly changed.
- Private résumé extraction remains zero member credits and requires its existing daily safety limit. Free Daily Challenge review and editorial tariffs remain fixed by their existing policies; its dedicated free review count remains in Daily Challenge settings. Global spending limits remain in Spending limits. Output token ceilings remain in feature response settings because they are technical response limits, not credit allocations.
- Normal Course AI and advanced feature-route forms no longer submit tariffs, daily request caps or feature budget caps. The centralized endpoint only accepts those policy fields, uses quota authorization, locks records, updates tariff versions and audits changed values. Legacy write endpoints remain compatible for existing clients.

## Member experience
- Suggest with AI opens an inline field comparison in the résumé editor, not a popup. The existing real gateway, membership eligibility, consent, idempotency, credit acceptance and status endpoint are reused. Only the selected field is sent; oversized fields must be shortened rather than silently truncated. Suggestions are editable before applying; keeping the original leaves the field unchanged. Regenerate starts a new paid request; checking status does not. Existing queued requests may continue if the member keeps the original.
- A single inline panel is active at once. Applying verifies the original field is still unchanged. Changing the target or replacing document data clears the panel. During a pending request the editor is temporarily locked; Keep original remains available once the initial network submission completes. Full-résumé analysis and document-import dialogs are unchanged.

## Deployment
No new migration or dependency. Install the existing dependencies, rebuild frontend assets and clear caches. Test with the existing Laravel test environment before production rollout. The full archive excludes stale public/build assets; the changed-files archive is relative to Archive 4.zip.

## Verification
67/71 selected Node regression checks passed. Four failures match the original archive; two older assertions were updated for the intentionally moved controls/refresh props. Seven changed TSX files transpile without syntax errors; four PHP files pass lint. Laravel integration tests, full TypeScript type checking, production build and browser testing are not verified: vendor/node_modules are absent. New tests: CentralFeatureLimitsTest and centralAiUsageInlineResume.test.mjs. No live AI calls or production changes were made.
