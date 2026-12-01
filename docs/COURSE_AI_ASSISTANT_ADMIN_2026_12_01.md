# Course AI Assistant — administrator setup

## Root cause and scope
The previous assistant used `ask_ai`. Its catalog definition existed but the uploaded project had no migration creating that feature or its published prompt. Without an enabled feature row, the lazy session endpoint returns `FEATURE_DISABLED` and the shortcuts and Send are disabled. The live database was not inspected, so a missing row, a disabled global switch or another configuration problem could also be responsible for the screenshot.

The new `lesson_ai_assistant` operation has its own route, model, enabled flag, minimum membership (Plus/Pro or Pro), credit tariff, per-member daily cap, output limit, optional USD budget and versioned prompt. It is registered in an additive data migration with a published baseline prompt and **disabled** feature. Proposed defaults are gpt-5-nano, 1 credit, 10 requests/day, 1500 output tokens and Plus minimum. Review these before enabling. The configuration applies to all eligible enrolled course lessons; there is no independent per-course override.

The existing `feature:ask_ai` conversation/reply quota family is deliberately retained, so previous lesson histories and quota counters remain available and are not reset. General Ask AI retains its own separate feature configuration; old lesson clients posting `ask_ai` are mapped to the new lesson feature before admission. Existing accepted legacy jobs retain their existing configuration. PMP token allocations are not used. The existing queue, encrypted credentials/messages, moderation, authorization, budget holds, credits and refunds are reused. No new database tables or columns, no extra normal lesson-page queries, and no dependency changes.

## Deployment
Install locked Composer and npm dependencies in the deployment/build environment. Use a supported Node version (22.18+ or compatible newer), and rebuild compiled frontend assets; public/build in the archive is unchanged.

```
composer install
npm ci
npm run types:check
npm run build
php artisan migrate --force
php artisan optimize:clear
php artisan queue:restart
```

Use your usual backup/release workflow. Ensure the interactive queue worker is running and the global `PM_AI_ENABLED=true` flag is set if AI is approved for this environment. Never enable global AI blindly if it was deliberately disabled. Restart long-lived workers after changes.

## Admin panel
1. Open **AI settings > Course AI Assistant** (`/admin/ai/course-assistant-settings`). This is a dedicated settings page using the shared PMP/Career Trends settings components, not a filtered Workspace table. The old URL redirects here.
2. Under API credentials, add or select a tested OpenAI credential with Responses and Moderations permissions. Use the OpenAI Primary routing target for a new course-only credential; assign it explicitly in Course AI Assistant instead of activating it globally. Do not paste the secret in a prompt or any course record.
3. Publish current, approved model pricing if missing. Confirm the approved global daily budget and optional monthly budget. Set a course feature daily USD cap if desired.
4. In AI usage management > Plan allocations, select **Ask AI / Course Assistant** for Plus and Pro. Publish approved positive daily, billing-cycle, per-conversation and concurrent limits with an effective time. Existing active Ask AI policies already apply; do not overwrite them unnecessarily. Ensure members have eligible active subscriptions and available AI credits. Policy publishing does not grant credits or enable the feature.
5. In Course AI Assistant, open **Manage connection** and select a verified primary credential and approved priced model. Save the connection. Use AI Workspace > Feature Configuration for optional compatible OpenAI backup routing and spending caps. In Course AI Assistant settings, review minimum membership, credit tariff, daily requests and output limit, then enable and Save settings. Use **Test connection** to send a small budgeted synthetic lesson question through the existing queue. This does not charge a member wallet or create a member chat. Test verifies the primary route, not all member entitlements or backup routes. If it fails, disable the feature until corrected.
6. Optional: use **Edit lesson prompt** to publish and activate a reviewed new prompt. The backend still adds mandatory lesson scope and moderation rules. This uses the existing versioned prompt permission and audit trail.
7. Open My Learning as an eligible enrolled member with credits and select AI Assistant. Refresh the assistant if it was previously open. Verify English/Bangla, follow-up, references, credits and enrollment restrictions.

Administrator permissions remain unchanged: active verified admins can select a route/model and enable the feature; granular `ai.manage_quotas`, `ai.manage_prices`, `ai.manage_prompts` are required for their respective actions. The existing privileged server command `php artisan ai:admin-permission ADMIN_USER_ID PERMISSION` can be used by an authorized operator to grant a missing permission. Do not grant permissions unnecessarily. No live keys, plans, budgets, credits or settings have been modified by this source update.

## Initial implementation verification (superseded by the settings-page update below)
34 focused Node regression checks passed (including the new feature contract and existing lesson, interview and AI workspace tests). All modified PHP files and six TSX files pass syntax checks. Added database-backed `CourseAssistantConfigurationTest` and updated `LessonAiAssistantTest` for enrollment, legacy-client compatibility, and feature isolation. Laravel feature tests cannot run without vendor/autoload.php and required PHP extensions. Production build cannot run because vp/npm dependencies are not installed. Live provider/queue verification and full TypeScript type checking remain outstanding. Run in staging:

```
php artisan test --filter='CourseAssistantConfigurationTest|LessonAiAssistantTest'
```

## Dedicated settings page correction

- AI settings now has its own CourseAssistantSettings page and uses shared Actions, Panel, CheckField, Field, AdminChoice, ConnectionPanel and the versioned prompt editor. English/Bangla shortcuts and lesson-only scope are fixed capabilities, not separate database toggles.
- Workspace Feature Configuration still lists `lesson_ai_assistant` with its complete route, quotas and existing diagnostic. Configure links to the dedicated page; the old workspace/course-assistant address redirects.
- Both interfaces read the same feature row. The dedicated behaviour form calls the central AiFeatureRouting service, reusing tariff version and prompt guards. It saves only feature behaviour (no route writes), so saving it cannot clear the primary/backup credential or USD cap. A disabling save does not require a healthy credential or approved model price.
- Manage connection now recognizes the course operation and uses the existing WorkspaceConnectionPicker endpoints, optimistic assignment guard, credential eligibility checks and diagnostic queue. It reloads saved connection status without resetting unsaved behaviour controls. Prompt publishing and plan allocations remain independent audited actions. Feature settings and connection changes are separate saves; refresh a page after editing it in another browser tab.
- No new migrations are introduced by this correction. If the original course assistant registration migration has not run, deploy it using the normal migration workflow. Rebuild frontend assets; the old compiled assets have not been regenerated.

Verification for this correction: 45 of 48 focused Node checks passed (three unrelated Daily Challenge/navigation assertions reproduced in the original archive). All five changed PHP files passed lint and four TSX files passed transpilation syntax checks. The feature test includes both-direction synchronization, shared credential selection, stale assignment rejection, quota permission and route preservation. It could not be run because Composer dependencies are absent. Full TS type checking and production compilation cannot run without npm dependencies. No live API requests or browser end-to-end tests were performed.
