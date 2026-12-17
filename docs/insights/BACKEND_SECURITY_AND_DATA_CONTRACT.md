# Backend, data ownership, and security contract

## 1. Repository discovery

Verify actual framework versions and architecture from the repository. Do not assume Laravel, React, Inertia, database engine, queue driver, or package versions without inspecting the project.

Map each UI capability to its existing canonical:
- route/controller/action;
- model/table or external data owner;
- service/provider;
- queue/job;
- policy/permission;
- validation contract;
- audit/logging mechanism.

Record the mapping before implementing integrations.

## 2. Reuse and ownership

- Reuse existing article, draft, revision, review, subscriber, comment, and AI request/run owners where appropriate.
- Do not create duplicate tables/models/services/routes for an existing capability.
- Do not reuse a semantically different workflow merely because its screen looks similar. For example, a generic comment report is not automatically a factual accuracy report.
- Do not present a configuration form as persisted unless its values are actually saved and reloaded.
- Do not claim operational monitoring without real telemetry.

## 3. Configuration

For each of the nine Configuration sections, determine:
- canonical persistence owner;
- schema and validation;
- read/write API or server action;
- authorization;
- defaults and migration requirements;
- secret handling;
- audit requirements.

Do not create nine new persistence domains simply because the UI has nine sections. Persist settings through the existing canonical settings architecture where appropriate. If ownership is unclear, document a decision rather than inventing a new store.

## 4. Security

- Enforce server-side authorization for every read and mutation.
- Validate and authorize file uploads.
- Protect URL ingestion against SSRF, private-network access, unsafe redirects, and unsupported schemes if URL fetching is implemented.
- Keep AI provider credentials server-side.
- Redact secrets and sensitive source content from logs.
- Apply CSRF protections and existing rate limits.
- Use transactions and idempotency where the current architecture requires them.
- Do not expose unpublished drafts or subscriber data to unauthorized users.
- Preserve audit trails for review, approval, and publication.

## 5. Data integrity

- Do not use prototype localStorage or hardcoded arrays as production persistence.
- Do not seed fake production metrics or fake articles.
- Do not fabricate generation progress, accuracy scores, evidence, costs, or telemetry.
- Respect revision identity and exact-revision review semantics if present.
- Preserve existing publication and permission rules.

## 6. Safe verification

Use isolated test databases and test credentials. Do not change production configuration or data to make tests pass. Distinguish SQLite/test-driver results from PostgreSQL or production-driver verification. Never claim one proves the other.
