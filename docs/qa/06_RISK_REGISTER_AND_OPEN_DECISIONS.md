# Risk register and open decisions

This is an initial register based on direct source comparison. Claude Code must revalidate each item against the target branch and staging configuration before changing status.

| ID | Risk / discrepancy | Evidence in supplied source | Why it matters | Required QA action / owner decision | Initial status |
|---|---|---|---|---|---|
| RISK-001 | Daily Challenge cap and timezone do not match the release acceptance in the archived baseline. | `AiGateway.php` uses UTC start-of-day; `daily_challenge_settings.max_reviews_per_user_daily` migration default is 10. Release Plan requires cap 1 and Asia/Dhaka calendar day. | A generic daily cap can still allow too many evaluations and reset at the wrong local time. | Verify effective DB cap is 1; test same-day second request, concurrent admissions, failure release and Dhaka midnight. If source still uses UTC, mark relevant tasks Fail and propose a targeted fix. | Release-blocking until resolved |
| RISK-002 | Daily Challenge archive eligibility is undecided. | Tracker task DC-039 asks Aminul to confirm whether archived challenges qualify. Release Plan says confirm archive eligibility. | QA cannot declare expected behavior without the decision. | Keep DC-039 and dependent archive evaluation tests Blocked until Aminul records the rule. | Blocked / decision required |
| RISK-003 | Payment controls are spread across more than one config family. | `config/payments.php`, `config/pmwaypoint.php`, and `config/pm-ai.php` each expose payment/purchase switches. | Testing only one flag may miss a live checkout/refill path. | Inventory all payment and refill routes; inspect effective flags and gateway adapter; prove no live checkout/charge. | Must verify in staging |
| RISK-004 | Membership policy may be DB-published and override source-file defaults. | `ModuleAccess::published()` reads `membership_module_access` id 1 and falls back to `config/module-access.json` only when no published row exists. | Source-file values may not represent current runtime entitlements. | Read the effective published policy in a safe test/staging context and test server-side route gates for each persona. | Must verify in staging |
| RISK-005 | App routes can be mounted below `/home`. | `ApplicationPath::prefix()` returns `/home` when launch is enabled; `routes/web.php` mounts application routes under it. | Incorrect assumed URLs may cause false 404 conclusions or missed route protection. | Determine the active launch flag and derive paths from named routes. | Must verify per environment |
| RISK-006 | Laravel default timezone is UTC while local business operations use `Asia/Dhaka`. | `config/app.php`; Daily Challenge and other domain services explicitly use `Asia/Dhaka`. | A generic UTC date query can break Dhaka-calendar-day acceptance. | For every date-based task, identify the contract timezone and test exact boundaries with frozen clocks. | Must verify per feature |
| RISK-007 | Old root Claude instructions describe another task. | Archived `CLAUDE.md` scopes work to visual COR-01–COR-08 corrections, not the supplied 462-task tracker. | Claude Code could ignore module QA scope or modify unrelated visuals. | Replace/merge the root instructions with this pack and retain the old file only in version control/history. | Addressed by this pack |
| RISK-008 | Archive may differ from deployed commit. | Uploaded ZIP is a point-in-time source archive; no deployment identity is proven by the archive. | A passing archived suite may not test the release candidate. | Record branch, commit and deployed build from the actual repo/staging environment before sign-off. | Must verify |
| RISK-009 | Runtime secrets/infrastructure settings were not audited from `.env`. | Source archive inspection intentionally avoided exposing secret values; effective external service configuration not established. | HTTPS/cookie/CORS/storage/logging/backup/provider controls depend on runtime infrastructure. | Verify settings without printing secret values; attach redacted evidence. | Must verify |
| RISK-010 | Release decision is pending. | Workbook Dashboard shows Aminul final decision Pending. | Passing tests do not constitute release authorization. | Obtain explicit go/no-go with date/time and scope. | Pending |

## Daily Challenge checks requiring explicit proof

- **DC-016 / DC-021 / DC-022 / DC-025 / DC-026:** one evaluation allowance display and server-side cap.
- **DC-017 / DC-027:** concurrent submissions do not exceed one admitted request; use reliable DB row locking.
- **DC-018 / DC-029 / DC-037 / DC-038:** failed provider calls release the successful-use allowance and leave the published challenge readable.
- **DC-019 / DC-028:** duplicate client request key returns stored receipt; no duplicate provider operation.
- **DC-020 / DC-031:** allowance resets at Dhaka midnight, not UTC midnight.
- **DC-030:** independent quota per authenticated member.
- **DC-032:** direct API cannot bypass cap.
- **DC-033:** answer submission remains possible after evaluation allowance is used.
- **DC-039:** blocked until archive eligibility is approved.

## Release-scope reminders

- Free launch does not include live checkout or payment capture.
- AI Resume Builder and AI Interview Preparation remain internal-only until plan/payment approval.
- Public member AI generation is not enabled for Newsroom.
- Courses expose only approved tested non-AI content; otherwise Coming Soon.
- PMP remains unavailable to Free members and is completed last.
- No test-data deletion without exact ID approval, backup and successful restore proof.
