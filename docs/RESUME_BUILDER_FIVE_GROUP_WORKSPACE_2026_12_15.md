# Resume Builder — five-group workspace and template picker

Applied to the supplied Archive 5 source. Changed files only. No database migration, new packages, or new backend endpoints. Existing private encrypted session draft storage carries the selected template ID and completed group IDs. Saving a draft does not submit the member profile. Explicit profile submission retains its existing full-document contract (including fields hidden in the chosen layout, subject to profile visibility settings).

## Member workflow

The five ordered groups in `resumeBuilderGroups.ts` cover all sixteen editor sections. `ResumeBuilderStepper` filters the left form, and progress reflects successful Save & Continue, not an AI score. On a field edit the affected group loses completion. The server validates populated visible entries in completed groups; empty optional entries do not block draft completion. Name and email are required in the personal group. An empty template-filtered group can be completed. Template changes reset completion so requirements can be checked again. The existing quality check is separately labeled local quality. Uncompleted visited-state is local to the editor; completion is session-persisted.

The desktop workspace has two native scrolling panes, a fixed-in-workspace header/stepper/footer and preview toolbar, and a full-document preview that is independent of the current editor group. Smaller viewports stack the panes. The shared member site header is not rewritten. Native Ctrl+scroll is not intercepted. Preview zoom, Fit to Page, full-document mode, active-section highlighting, and PDF/Word export reuse the existing A4 rendering approach.

Inline AI rewriting compares original and suggested text, can preview proposed wording without mutating the draft, and supports default, metric-focused, action-oriented and concise tone preferences. Tailoring takes an optional target job description. Existing consent, entitlement, request reservation, retries and usage tracking remain authoritative. No invented AI score or metrics. Cancel does not insert wording; a request already accepted by the gateway may still complete and be charged under existing rules.

## Template scope

Six centrally defined, server-validated presets (Oxford Classic, Modern Professional, Agile Technical, Executive Minimal, Essential Minimal, Academic Research), three single-column presentation styles, dynamic gallery categories/counts, preview with the live document, and apply/cancel. The PHP catalog controls visible fields and section order, and the client projects the same configuration. Hidden data stays in the unprojected draft and is omitted from the applied preview and exports. The existing profile export uses the backward-compatible Oxford default. Selection is session-draft metadata, not a persistent multiple-draft catalog. Database-backed admin template CRUD/versioning, two-column rendering, custom template authoring and independent persistent drafts are not part of this update. Thumbnails are schematic; the large preview uses actual draft data.

## Validation

- Four focused Node regression tests passed; strict TypeScript checking of the pure schema/group/template/date helpers passed.
- Standalone PHP projection and Word content checks passed for all six presets; Python XML parsing validated 48 generated XML parts. The container PHP lacks DOM; the test also checks XML with DOM when present.
- PHP lint and TypeScript/TSX syntax transpilation passed for changed source/test files.
- Broader regression selection: original archive 37/50 passing, 13 failing; updated 41/54 passing, the same 13 test names failing. Assertions covering intentionally superseded UI/export contracts were updated.
- Added Laravel feature test for session metadata, hidden export data and group validation; not executed because Composer vendor packages are unavailable. Full `npm run types:check` and `npm run build:ssr` could not be completed (missing installed project dependencies, including `vp`). Actual browser layout, accessibility interaction, PDF printing and real AI requests remain unverified. Run locally before deployment.

## Local verification

From the project root, after copying files and using the project's supported Node/PHP versions and installed dependencies:

```bash
npm run types:check
npm run build:ssr
node --experimental-strip-types --test tests/Regression/resumeBuilderWorkspace.test.mjs
php tests/Regression/resumeBuilderTemplates.php
php artisan test --filter=ResumeAssistantBuilderTest
php artisan optimize:clear
```

Use an isolated test database for Laravel tests. On deployment restart existing long-lived AI queue workers to load updated writing guidance. No migration is required for this patch.
