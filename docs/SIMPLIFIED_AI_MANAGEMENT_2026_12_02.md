# Simplified AI Management — 2 December 2026

## Scope
One collapsible AI Management group replaces the two long sidebar groups. Five entries: Overview, Connect AI, AI features, Usage & limits, Advanced. All 17 previous destinations remain reachable through these groups and the admin search. Old URLs and write endpoints are unchanged. The Daily Challenge main menu remains intact. Active category selection is query-aware for Daily Challenge AI, and detailed pages have a Back to category link. Feature links and group definitions share one navigation catalog with explicit categories so new features can be added without expanding the sidebar.

The overview includes a three-step guide (save provider credentials, set spending/member limits and test/activate the key, configure individual AI features). The existing overview metrics remain; detailed activity, budget charts and routing are available in a disclosure. Four new read-only navigation hubs reuse the admin layout and cards and load no AI registry, usage, credential or budget records. They use the existing authenticated workspace GET route and authorization. The API key dialog uses the same existing form, defaults and write endpoints, with optional pool, priority, key budget and status in an Advanced section. Service selection uses the existing human-readable routing target rather than the pool label. The route form prioritizes model and key selection, retaining backup and spending controls under Advanced. Existing saved values and validations remain; no automatic activation, enabling, spending or AI calls are introduced.

No migrations, database columns, dependencies or changes to the AI execution, billing, moderation, routing, permissions, model, prompt or credit services. Existing configuration values remain untouched until explicitly saved. The global gateway remains server-controlled (PM_AI_ENABLED); the overview displays a notice when it is disabled. No credentials, prices or limits are auto-created or changed.

## Verification
- Original archive: 38/40 selected Node source-regression checks passed. Updated archive: 41/43 passed, including three new checks; the same two pre-existing failures are in `featureAiSettings.test.mjs` (old Daily Challenge form/label assumptions). Intentional sidebar assertions were updated to test the consolidated navigation instead of the previous menu structure.
- PHP syntax checks passed for the controller and new feature test; TypeScript transpile syntax checks passed for all five modified/new TypeScript/TSX files.
- New Laravel feature tests cover admin-only access, hub props and absence of provider calls. Not executed here: Composer/vendor dependencies are absent. The production build command is blocked by missing `vp` (node_modules absent). Full type checking and live browser/AI testing not completed. No deployment performed.

## Deployment
Overlay the changed files into the source checkout, retaining existing `.env`, Git history, persistent storage and data. With project dependencies installed and supported Node.js (22.18+), run:

```
npm run types:check
npm run build
php artisan optimize:clear
php artisan test --filter=AiManagementHubTest
```

Run tests in a test environment, not against production data. If dependencies are missing, install using the existing lockfiles. No new migration is needed. Verify the five destinations, existing direct links, Daily Challenge active state, all six feature settings, key add/test/activate, budget changes and advanced routing in a staging environment using approved test credentials. The full source archive omits stale compiled assets, framework cache/session/view artifacts and local Inertia developer traces; rebuild before deployment. Do not overwrite persistent production storage or run demo seeds.
