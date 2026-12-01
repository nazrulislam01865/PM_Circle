# Lesson AI context and shared deletion confirmation (2026-12-01)

## Scope

This change uses the latest supplied project archive. The existing Laravel AI gateway, lesson access checks, queues, credits, moderation, feature routing and encrypted conversations remain the source of truth. The existing course workbook and learning-progress architecture are unchanged.

## Context selection

`LessonAiContext` builds an allowlisted context from the authorized saved lesson. It includes bounded course/module/lesson titles, outcomes, takeaways, ordered reading sections, cue cards, practice scenario and its learner-visible sample answer, references and transcript as budget permits. For short lessons the available sections are included in full within the byte cap; larger lessons use local Unicode keyword matching, explicit section/selected-text pointers, practice/revision intent and a broader fallback for no matches. Long sections may be excerpted. The server derives selected passage text from authorized content and checks offsets. No quiz answer bank, private notes, profile data, uploaded file body or other lesson is retrieved. Keyword matching is not semantic or cross-language retrieval; use active section or selected passage for more precise grounding.

The normal lesson page still makes no AI calls. Quick actions prefill the assistant rather than charge automatically. The reading section actions sit outside the annotation text root; the selection toolbar uses existing Unicode offsets. The assistant presents up to three validated section references and up to three short suggested follow-up questions. Existing message history with a single heading remains displayable. The backend pins response schema version 2 on new course requests; earlier accepted requests still use version 1. Existing administrator-authored prompts are preserved; mandatory runtime instructions describe the new response schema. Publishing a new course prompt stores v2 schema metadata. A diagnostic uses the same versioned schema.

## Admin

AI settings > Course AI Assistant > Usage & credits:
- Maximum lesson context: 6,000–18,000 UTF-8 serialized bytes, default 12,000. This is a byte cap, not a tokenizer-exact limit; system instructions, question, history, envelope and response have separate overhead.
- Recent conversation messages: 0, 2, 4, 6, 8, 10 or 12 (default 6). Each history message is capped at 600 UTF-8 bytes; zero skips the history query.
- The existing output token setting, credential assignment, credit tariff, membership and usage limits are unchanged.

The new settings use two nullable columns on the existing `ai_features` row. Admission passes the settings from its existing feature lookup and pins them in the encrypted request payload. The worker reauthorizes the lesson and uses those limits; it does not fetch any additional lesson or configuration data. Budget admission reserves conservatively for serialized context and history, so actual charges/usage may be lower. No external retrieval call, vector database, embeddings, new table, or new dependency is introduced. Redis context caching is deferred pending profiling.

## Delete confirmation

The shared `DeleteContentDialog` and the course, post and scenario-answer endpoints accept DELETE in any ASCII letter case, with surrounding whitespace. Partial/incorrect words are rejected. The shared confirmation field gap uses the existing `--s3` token; focus outline and paste/drop protection remain intact. Comment deletion retains its existing simple confirmation. The separate CLEAR activity-history confirmation retains its previous validation semantics but benefits from shared spacing. No deletion is executed by this update.

## Verification and deployment

Targeted Node regression suite: 33/33 passed (including actual PHP selector tests with test-only mbstring shims because the local PHP image lacks mbstring). All 20 modified/new PHP files passed syntax lint; five TSX files passed transpilation syntax checks. Full Laravel integration, PostgreSQL migration, full type checking, Vite build and live OpenAI calls were not run in this environment (vendor/node_modules and PHP extensions unavailable; Node 22.16 below project Vite Plus requirement). Run feature tests on staging with production-compatible dependencies, then migrate/build/restart workers. No live settings changed.

```sh
composer install
npm ci
npm run types:check
npm run build
php artisan migrate --force
php artisan optimize:clear
php artisan queue:restart
```

Use Node 22.18+ or compatible newer version. Back up the database before migrating; there are no destructive data operations. Confirm AI settings, use Test connection, and verify a short lesson, a long lesson, contextual questions and delete confirmation on staging. The feature remains subject to existing configured gateway, plan/credits and API permissions.
