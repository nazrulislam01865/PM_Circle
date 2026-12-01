# Lesson AI Assistant and worked examples — 2026-12-01

> Current configuration: the dedicated `lesson_ai_assistant` feature replaces `ask_ai` for new lesson requests. Use AI settings > Course AI Assistant and the centralized AI Workspace. Follow `COURSE_AI_ASSISTANT_ADMIN_2026_12_01.md` for current setup and deployment.

## Scope

- Add AI Assistant after Lesson in the enrolled member lesson activity tabs. Reading, video, discussions, notes, reviews, progress, cue cards, question grading, resources and course hierarchy remain unchanged.
- Reuse the course workspace card, guide controls, Inter typography, existing icon library and guide palette. The chat uses a right-aligned pale-blue learner bubble, left-aligned neutral assistant bubble, two explanation shortcuts, Send and verified reading-section links. A short credit notice is shown before a chargeable request.
- Highlight explicit worked-example reading sections with a pale background only. The rendering preserves the original canonical Unicode reading text, annotations, reading-section anchors and quiz revisit positions. Structured reading sections use their stored heading and body; legacy standalone worked-example headings are also recognized. No course content is rewritten.

## AI architecture and permissions

The lesson assistant uses the dedicated `lesson_ai_assistant` feature and the existing `feature:ask_ai` quota family, not the PMP-specific token allowance. Existing approved model, credential routing, moderation, output schema, queue, credit tariff, reservations, refunds, budgets and audit history are reused. An eligible Plus/Pro member must be enrolled in a published course, with an allowed membership tier. Only server-loaded content from the selected lesson is sent. Context is bounded to 16,000 reading characters, 4,000 transcript characters, short takeaways/outcome/references, relevant reading headings, and the existing bounded conversation history. Private notes, member profile information and hidden quiz answer keys are not included. Enrollment and feature eligibility are checked again before queued generation. The assistant gives educational explanations, not exam grading.

The existing 50-character subject-type column holds `lesson:` plus a lossless base64url encoding of the existing content key, with course ID as subject ID. This prevents conversation reuse between courses, lessons and general Ask AI. Conversations and messages are persisted in existing encrypted AI storage. A session is loaded only when the AI tab is first opened; a bounded history and pending request are restored when returning to a lesson. Failed/ambiguous submissions retain their idempotency key for retry; bounded polling supports explicit status recovery. No extra queries run during normal lesson page rendering, no new dependency, table or migration is required.

## Configuration

Use **AI settings > Course AI Assistant** (`/admin/ai/course-assistant-settings`) and the existing AI Workspace for approved model pricing, credential assignment, backup routing and budget controls. See `COURSE_AI_ASSISTANT_ADMIN_2026_12_01.md` for setup and verification. The existing registration migration supplies the disabled feature and baseline prompt. Do not enable or reconfigure general Ask AI just to activate the course assistant. Existing shared `feature:ask_ai` reply limits and member credit balances still apply.

## Verification and deployment

- 22 focused Node regression checks passed (including seven new checks, three directly exercising the reading-range helper).
- Four changed/new TypeScript/TSX files passed TypeScript transpilation syntax checks, not a complete project type check.
- 45 browser fixture checks across nine viewport widths (320–1920px) passed using Chromium and actual project CSS, including absence of horizontal overflow, user/assistant colours, absence of example border/shadow, and exact DOM text/range equality. These fixtures are not a live React/Laravel app.
- Modified/new PHP files passed syntax checks. Added `LessonAiAssistantTest` for enrollment, scope isolation, idempotency, history, credit charge and queue authorization recheck. It could not be executed here: `vendor/autoload.php` and required PHP extensions are unavailable. Offline npm installation failed because required packages are not cached; current Node v22.16.0 is below the project's Vite+ requirement. Production build, actual live provider calls, and full end-to-end testing are unverified.

Use Node 22.18+ supported by Vite+, install locked dependencies, run `php artisan test --filter=LessonAiAssistantTest`, `npm run types:check`, and `npm run build`. Clear/rebuild Laravel caches in the usual deployment workflow and restart long-lived queue workers after deploying backend changes. Rebuild compiled frontend assets before using this release; the original compiled assets are intentionally retained and not updated in the archive.
