# Interview administration: inline forms and simplified setup

## Scope
- Add/edit member options, question sets and questions now use the existing catalog page as a full-width editor rather than a dialog. Import uses the same inline treatment. Cancel and successful save return to the current list; validation errors preserve the editor. Delete confirmation remains a dialog.
- The selected catalog tab is retained in the URL using client-side Inertia navigation. Filters and existing CRUD routes are preserved. A filtered question set is preselected for new questions/imports when applicable.
- Practice settings display timing, availability and job-description targeting first. Banner content, question mix percentages, and role/focus mappings remain accessible in collapsed sections. The three redundant editable mix-label inputs are removed, but previously stored labels remain intact. The form submits the required timing value and only changed optional fields, using the existing server-side merge and validation.
- A new GET route, `/admin/interview-preparation/ai`, renders the same `interview-assistant` AI Workspace operation with Interview Preparation navigation. The route retains the existing admin middleware, workspace authorization and request throttling. Saving and testing still use the existing central endpoints, model registry, credential restrictions and credit/budget controls. Usage limits, backup routing and versioned prompts remain centrally controlled. The existing AI Management entry continues to work.
- No migrations, new dependencies, new AI provider calls on page load, new credit system or changes to member interview logic.

## Verification
- Interview regression suite: 60 of 64 pass, with the same 4 failures as the original 55 of 59 run.
- Adjacent AI settings suite: 10 of 11 pass, with the same 1 failure as the original.
- Five new static regression checks pass. Five changed TSX files pass TypeScript syntax transpilation; four changed PHP files pass `php -l`.
- Two Laravel integration tests were added for route permissions/shared feature configuration and preservation of saved practice settings. They could not be run because vendor and node_modules are absent. Full TypeScript checking, build, live browser interactions and AI diagnostics are not verified.

## Apply to current project
From the PM_Circle project root, apply the patch ZIP, then run:

```bash
php artisan optimize:clear
node --test tests/Regression/interviewAdminInlineSettings.test.mjs
php artisan test --filter='InterviewAdminCatalogTest|CompleteAiSettingsNavigationTest'
npm run types:check
npm run build:ssr
```

Use a Node version supported by the existing package lock. On production, deploy the PHP route and controller together with rebuilt frontend assets; refresh the Laravel route/config caches according to the existing deployment workflow. No database migration is needed. Do not overwrite .env or storage.

Manual verification: open each editor, submit invalid and valid values, cancel, import a CSV/XLSX, confirm delete, change basic practice timing and confirm custom labels/mix/roles are preserved, and visit the AI tab from both normal and prelaunch mounts. Change and save an approved AI connection, check the same settings in AI Management, and manually test the saved connection if provider quota permits.
