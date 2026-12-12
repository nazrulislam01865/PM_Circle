# PMP administration: import usability and dynamic classification

## Changes
- Import: drag-and-drop or browse for a single Excel/CSV file, filename and size, change/remove, extension/size/empty-file checks, upload/processing/error/success states, and opt-in activation in a separate action row. Existing atomic server-side import and 1,000-row/5 MB limits remain in place.
- Add/edit question: shared sticky Save/Cancel footer, mobile two-column actions, no automatically selected question classification for new records.
- The existing shared Question types catalog is unchanged. Five new Master Data categories supply PMP exam domains, difficulties, approaches, review statuses and question visibility statuses. Labels, order and activation are admin-managed; stored classification codes remain stable because exam selection, membership restrictions and approval depend on them. The All statuses filter is a UI-only unfiltered query action.
- The question bank, dedicated editor, sample-question filter and server-side validation use the database catalog. A stored inactive classification may be retained when editing its existing question; it is not a new-question/import choice. Legacy CSV/Excel stored codes and scoring behavior remain unchanged. The existing workbook template uses canonical stored values rather than renamed display labels.
- AI provider/model/credential selection continues to use the existing AI configuration, not classification master data. New answer scoring formats are outside scope.

## Deployment
Apply the patch to the current Archive 9 source version, back up the database as usual, run `php artisan migrate`, `php artisan optimize:clear`, and `npm run build`. No new tables or dependencies. The additive migration uses `insertOrIgnore` to preserve existing master data and is non-destructive on rollback. Keep the deployment's existing environment and storage. Full source ZIP omits stale compiled frontend assets and transient runtime files.

## Verification
- 420 application PHP files linted successfully; new migration and changed feature test linted successfully.
- 4 changed TS/TSX files passed transpile diagnostics (not a full type-check/build).
- 22 targeted Node regression tests passed, including four new checks.
- Broader PMP Node suite: 58/65 passed; seven failures are identical to those in Archive 9 (54/61 passed before changes).
- Existing PMP admin static check passed. The separate import/header static check has the same pre-existing member header assertion failure as Archive 9.
- Laravel integration tests added for catalog rename/order/deactivation, historical edit preservation, import rejection and sample filtering. Not executed here: vendor/node_modules and configured test database are unavailable. Browser visual testing and full frontend build remain unverified.
