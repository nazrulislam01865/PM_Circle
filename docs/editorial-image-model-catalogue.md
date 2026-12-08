# Editorial image model catalogue

The image picker previously returned only active image registry rows plus the configured legacy default. An installation without other registered image models therefore showed only the default.

The data-only migration `2026_12_09_000001_register_openai_image_catalogue.php` inserts 11 model identifiers documented by the OpenAI Images API on 2026-12-08 (including snapshots and the latest alias). It does not overwrite existing model records, prices, credentials or feature assignments. Retired DALL-E models and GPT Image 1 are not seeded. Rollback intentionally retains catalogue data so existing assignments and pricing history are not destroyed.

Source: https://developers.openai.com/api/reference/resources/images/methods/generate

Manage future models in AI Management > Connect AI > Models & prices. Register the identifier as Image generation, activate it, and approve the applicable pricing. The dropdown is database-driven; no per-version selector list or additional network request is used. The image protocol supports GPT Image identifiers and the documented chatgpt-image-latest alias. The alias may change upstream; use a pinned version where predictable model behavior is required. Existing shared Daily Challenge/Career Trends connection and credential validation are unchanged. Unpriced models are visible but cannot be selected for paid connection testing. API access and compatibility are verified by the existing paid image connection test; catalogue registration is not proof of access. No automatic provider catalogue synchronization is added. The existing model-price accounting format remains unchanged; verify applicable input/output rates and budget before enabling each model.

Verification: 9 standalone PHP classification assertions; 27 existing Daily Challenge model assertions; PHP syntax checks; TSX transpilation; 21 of 23 selected Node checks passed, with the two failures reproduced in the original archive (feature table columns and old topic rotation source assertion). New Laravel feature coverage is included but not run in this environment because dependencies and the runtime database are absent.
