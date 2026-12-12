# Resume extraction: settings and shared credits

## Admin workflow
Open Administration > AI Management > AI Resume Assistant (or `/admin/ai/workspace/resume-assistant`). The existing Document extraction connection section now exposes Maximum output tokens next to its saved model and credential. Save changes; the value is persisted through the existing feature route and checked for concurrent edits. The existing supported validation range is 2,000–10,000. For the reported 6,000-token limit issue, set 10,000 and test once. Saved models, keys, enablement, and other settings are not automatically replaced.

## Credit accounting
Both AI extraction paths use the existing shared member wallet and the central resume_rewrite credits-per-1,000-generation-tokens tariff. No new wallet, grant type, or pricing row. A conservative input-byte estimate plus the configured output budget is reserved before a provider request. The existing pricing helper settles actual input + output tokens (including reasoning tokens where reported), capped at the authorized reservation, on validated success. Known failed extraction releases member credits while recording actual provider cost when usage is present. Definitive provider rejection releases the hold. Unknown provider outcomes retain the reservation for existing reconciliation. Local extraction remains free. Complimentary access follows the existing central complimentary allowance policy. The existing configurable daily safety cap and provider budget cap remain in place; those are not a separate credit allocation.

The central usage screen displays the shared rate; select Resume writing suggestions to change it. Member extraction review shows credits used. Private input and output are not added to the AI request log; the result is delivered through the existing extraction response. Request history contains safe status and usage metadata only.

## Reliability
Output validation now precedes ledger completion. Incomplete output due to max_output_tokens is recorded as EXTRACTION_OUTPUT_LIMIT; malformed and declined results have separate codes. The existing configured timeout replaces the editor's fixed 35-second deadline. Reasoning effort follows existing provider adapter conventions. No automatic retry on ambiguous provider outcomes; no automatic paid retry on incomplete output. The editor stays synchronous and is not converted to a new queue in this change.

## Verification
420 application PHP files and changed PHP test files passed syntax checks. Four changed TSX files passed TypeScript parser checks. Four new focused static/calculation tests passed; combined related Node tests: 16/19 passed, with the same three baseline failures. Laravel integration tests for setting persistence, shared wallet settlement and incomplete-output release are included but not executed here (vendor/node_modules and configured test database unavailable). Full frontend build, browser behavior, and live provider extraction are unverified.

## Deployment
No new migrations or dependencies. Keep the existing .env, database, uploaded media and storage. Rebuild frontend assets and restart queue workers after applying the patch. Do not replace production storage with the source archive. No historical extraction requests are retroactively charged.
