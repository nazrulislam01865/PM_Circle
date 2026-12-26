# Member plan change and renewal: compiled-browser QA

**Result:** all 46 browser observations and six database-integrity checks passed against the final client manifest. Chromium at 390px and 1440px, actual local Laravel routes and independent synthetic member and staff sessions, an isolated migrated SQLite database, and disabled/unconfigured payments. No production traffic, gateway credentials, charge, or external HTTP.

- Free member: correctly shows Free, no fictitious expiry and no paid term-end action; comparison/upgrade link opens the real published plan catalogue.
- New Studio QA tier is listed and its preview works. An unpublished draft is not listed. Payment controls are absent and amount charged is None. The direct checkout POST returns 503 without creating an order.
- Paid member: existing Plus term and contiguous scheduled Studio QA term both show their recorded dates. The comparison link exposes current-plan renewal, other paid choices and a Return to Free action. The action identifies the final purchased term end; dismissed confirmation does not change the account.
- Explicit confirmation schedules the member's own last prepaid term to end; the updated state survives a full reload. Foreign/stale term IDs, missing confirmation and staff sessions are denied.
- An additional 24 observations cover light and dark theme at each width. The corrected, outlined Downgrade action and both confirmation buttons have measured text contrast of 6.08:1 to 8.81:1. Default, hover and keyboard-focus states passed; the downgrade control has a visible 2px focus outline and is keyboard operable.
- No page-level horizontal overflow at either width on Plan & usage and review checkout; no uncaught JavaScript exceptions.

Post-browser database inspection verified **zero payment orders or events**, exactly three preserved fixture terms, unchanged contiguous dates and foreign-member access, and precisely one confirmed term-end membership event. The JSON reports include the actual client-manifest digest and viewport observations.

Independently, the PHP payment-focused suite verifies configured-merchant behavior with synthetic receipts and UTC boundary dates. Live merchant activation and real monetary settlement were not exercised.
