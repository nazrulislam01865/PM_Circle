# Real AI insight generation workflow

## 1. Goal

The Create insight experience must do real work: accept supported inputs, initiate a real generation request through the existing PMWaypoint AI integration, persist a truthful run state, produce a draft, and move it through the existing review/publishing lifecycle where those capabilities exist.

A polished form alone is not an implemented AI workflow.

## 2. Discover before building

Audit the repository for canonical implementations of:
- AI provider clients and model configuration;
- credential storage and secret redaction;
- prompt templates and prompt/version management;
- generation request/run records;
- queued jobs and retry policy;
- source ingestion, URL fetching, document parsing, and file storage;
- draft/article models and revision history;
- editorial review and approval;
- publication and scheduling;
- usage/token/cost accounting;
- logs, metrics, tracing, and admin diagnostics;
- permissions, policies, and audit events.

Reuse the canonical owner. Do not add a second provider abstraction, duplicate run table, separate article store, or parallel approval workflow.

## 3. Creation modes

Inspect the prototype to identify every creation mode and its exact fields. Implement the visible mode selector and all corresponding fields. Do not assume that every mode is supported by current backend services.

For each mode, document:
- required inputs and validation;
- accepted file types/size constraints if uploads exist;
- source URL validation and safe-fetch policy if URL input exists;
- text/manual content limits;
- extraction and normalization behavior;
- duplicate detection if an existing service supports it;
- generation action and resulting draft lifecycle.

If a mode has no safe backend owner, retain the prototype UI but mark the action unavailable with a precise explanation and record the gap. Do not simulate success.

## 4. End-to-end lifecycle

Where supported, the real workflow should be:

1. User selects a creation mode.
2. User completes the mode-specific fields.
3. Server validates authorization, input, size, and policy.
4. A canonical generation request/run is created.
5. Work is dispatched through the established queue/job pattern when applicable.
6. The configured AI provider is called using server-side credentials.
7. Provider response, usage metadata, and status are persisted according to existing contracts.
8. The generated content is saved as a real draft/article revision.
9. The UI displays accurate progress, completion, or failure.
10. The editor opens the persisted draft.
11. Existing review, approval, scheduling, and publication workflows are used.

Never mark a run complete before the provider response and durable draft save succeed.

## 5. Status and failure semantics

Only display states backed by real state transitions. At minimum, map existing canonical states into clear UI states such as queued, processing, completed, failed, or cancelled only if those states exist in the project contract.

- Retry must create the correct canonical retry/re-run behavior.
- Failure details must be useful but must not expose credentials, internal prompts marked secret, or sensitive provider payloads.
- Timeouts and provider errors must be recoverable.
- Duplicate submissions must be handled safely.
- A page refresh must recover the real persisted run state.

## 6. Evidence, factual accuracy, and citations

Do not claim research, fact-checking, source verification, or factual accuracy scoring unless the application performs those operations using an approved implementation and stores evidence. Do not generate fake citations, synthetic evidence ledgers, or invented confidence scores.

If factual verification is not implemented, label it as unavailable/not performed rather than passing.

## 7. AI budgets and costs

Use actual provider-reported usage and an approved accounting contract. Never invent cost numbers, token counts, budget consumption, or synthetic run stages. Keep provider keys server-side and redact them from logs and UI.

## 8. Acceptance test

In an isolated test environment, demonstrate:
- a real configured provider request or a deterministic provider mock explicitly limited to automated tests;
- request validation and authorization;
- durable run creation;
- truthful status transitions;
- real draft persistence;
- visible provider failure handling;
- opening and editing the resulting draft;
- no secrets in responses/logs.

A mocked test does not prove production provider connectivity. Report both separately.
