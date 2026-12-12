# Shared Question Type Master Data

One catalog (`master_data_options`, category `question_type`) supplies the course question editor, lesson knowledge checks, public practice examples, bulk course review, and PMP question editor. The older Course question types category is relabeled Course question formats because it stores standard/scenario classification rather than answer behavior. The former PMP category is no longer exposed or queried; its legacy row is preserved for rollback.

The migration `2026_12_10_190000_seed_shared_question_types.php` inserts six supported answer codes without overwriting existing shared values and carries forward any custom PMP single-select label. No question records, attempt snapshots, or scores are rewritten. Course authoring uses canonical codes. PMP translates the shared `single_choice` row to its legacy `Single Select` storage/import value. The PMP scorer remains single-select only. All catalog entries, including Single choice, can be added, renamed, reordered, deactivated or deleted. Add restores an absent implemented answer behaviour with a custom label. Delete removes only the master-data row; existing questions and scores are not deleted. No type must remain active. New course forms use the first active entry in administrator sort order. When no supported type is active, new authoring is unavailable in that module. PMP continues to support single-answer scoring only; adding a genuinely new answer behaviour requires corresponding rendering, validation and grading logic. Existing PMP questions retain their historical type for editing, subject to the normal attempt protection. Legacy imports retain their documented format and reject inactive types.

Existing saved course questions can retain their inactive type in the standalone editor; existing public examples can retain their own inactive type using their saved ID. Bulk imports and bulk draft review require active types; reactivate a retired type or select an active one before resubmitting a bulk draft. Learner-facing legacy answer-type descriptions and scoring remain unchanged. New imports use stable stored codes, not editable labels.

Apply after the PMP question editor update (or use the full archive):

```sh
php artisan migrate
php artisan optimize:clear
npm run build
```

Tests: `php tests/Regression/shared-question-type-catalog.php`, `node --test tests/Regression/sharedQuestionTypes.test.mjs tests/Regression/pmpAdminOnDemand.test.mjs`. Integration coverage in `PmpExamAdminManagementTest` and `LessonQuestionManagementTest` requires the installed Laravel dependencies and configured test database. The standalone course domain tests require PHP mbstring. No production deployment is performed by this update.

## PMP dropdown visibility update

All active shared question types now appear in the PMP question editor in administrator-defined order. New PMP forms start with no type selected. Every choice carries a server-derived `can_save` capability. Selecting a type without implemented PMP scoring displays an explanatory notice and disables Save; the backend and workbook importer independently reject unsupported types. Existing single-select questions retain their storage value and may retain a retired type when edited, subject to existing attempt protections. No new answer handlers, scoring changes, or migrations are introduced.
