# PMwaypoint administrative permissions V5

Base: V4. This is a targeted permission-matrix presentation correction.

- Replace the fixed 11-action grid with two columns: Module and Available permissions. Each actual action has its own labelled checkbox. No placeholder, empty action cell, or dashed checkbox is generated for unsupported actions. All actions is offered only where a module has multiple action types. Modules with no real grant definitions are omitted; filtered empty results display one message.
- Preserve the shared role dropdown, search, all-action selection, required View logic, partial grants and read-only protections. Existing but protected permissions remain visibly labelled and disabled for users unable to change them. The protected Admin role remains automatic and read-only.
- Remove the forced minimum table width and nested scroll height. Actions wrap inside their row, and table height follows the content. No unrelated sidebar or user screens are changed.
- AI Editorial is an API-only entry (no standalone admin page). Its existing grant keys now appear within AI Management instead of a separate module row. Selecting a grouped AI action explicitly applies that action to all corresponding sub-sections including the editorial API; existing stored grants are not widened automatically. Grouped partial permissions retain their mixed state. All other functional modules remain as before.
- Registry verification: 19 display rows, 118 distinct permission keys, 248 unchanged named route mappings. No database schema or data migrations are necessary for V5. All previous migrations must already be applied.

## Verification

PHP syntax checks passed for the config and regression test. TSX transpilation reported zero syntax diagnostics. A standalone PHP registry check verified exact grant coverage, the absence of a standalone editorial row and that Audit Log exposes only View. The route authorization mapping was compared with V4 and is unchanged. A static Chromium fixture using the project CSS and equivalent markup passed layout checks at widths 1366, 1024, 768 and 390 pixels, with no horizontal overflow or action label clipping in the tested rows. Audit Log had one checkbox; Courses Delete could be toggled; the mixed state rendered. This was not a full React/Laravel browser test. Full feature tests, type checking and the build are not verified here because installed project dependencies are absent.

## Update

Apply patch on top of V4, then run:

```
php artisan optimize:clear
php artisan test --filter=StaffAccessTest
npm run types:check
npm run build
```

Install dependencies first if missing. No new migration in V5. If updating from an older version, apply all required prior migrations. The separate dark screenshot shows only rings and separators without identifying the page, so it is not possible to verify whether it depicts a separate UI defect; V5 addresses the permission matrix shown in the other screenshot.
