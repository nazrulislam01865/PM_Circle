# Native Word résumé importer (bounded first implementation)

The previous upload path extracted text and assigned a preset style. It did not retain the source Word layout. New DOCX uploads now use a separate `native-word` engine. Existing built-in and already published converted templates are unchanged; the original design cannot be recovered from an old definition. Delete/archive and re-upload an authorized, supported DOCX to replace a legacy converted design.

## Supported scope

- DOCX only, max 5 MB compressed. Paragraphs, ordinary tables and flow-based section layouts with supported field variables, or unambiguous labelled fields (e.g. `Name: Sample Name`, `Email: sample@example.com`, `Work Experience`, `Company: Example`, `Job title: Coordinator`, `Responsibilities: ...`). Download the existing Word sample from the admin page for the supported markers.
- One contiguous repeating paragraph block or contiguous table-row block per section. At least name and a supported repeating section are required. Experience and education require title and subtitle. Source example text is replaced, not published; explicit fields are projected from the existing private résumé schema.
- No JSON upload or manual section/style selector. Admin reviews actual PDF generated from the Word source and confirms distribution rights before publication. Templates with ambiguous content are rejected, not remapped to Oxford. The importer does not reject documents based on copyright-related wording. Administrators must confirm distribution rights before publication; technical and unmapped-content validation remain enforced.
- **Not yet supported:** arbitrary unlabelled samples, floating text boxes/shapes, candidate portraits, unmarked pictures, SVG/HD photo, embedded objects, external-only images and other linked resources, fixed-height rows, nested tables, nonempty headers/footers/notes, tracked changes, complex Word fields, and arbitrary multi-page marketing/instruction content. The supplied 259-job-resume-template.docx has these layout complexities, two additional non-resume pages, and an explicit redistribution restriction; do not publish without permission. Both external VML picture references have embedded fallbacks; removing those links is insufficient to make the actual layout supported. This is not a universal DOCX converter.
- Ordinary external hyperlinks in the main Word document are converted into plain visible text, retaining run formatting but removing the external URL. No network request is made. Inline decorative PNG/JPEG graphics are now preserved if Word marks them decorative (or their alternate description is exactly `decorative`). Linked pictures with an embedded raster fallback use that local copy; the external reference is discarded. No external resource is downloaded. A linked-only picture, portrait, floating object, or non-decorative image remains unsupported. This is not automatic portrait replacement. Administrators must verify that decorative images contain no personal data and that they have publication rights. The importer now reports multiple structural blockers together before rendering.
- Native preview is generated once on selection and explicitly refreshed by the member after editing. Native PDF zoom/print controls come from the browser PDF viewer. React section highlighting is retained for presets only. Exact rendering depends on installed fonts and LibreOffice; template expansion and overflow need visual testing. Native PDFs and DOCX use the same source and binding engine.

## Storage and deployment

Existing `resume_builder_templates` table and its `archived_at` column are required (apply existing migrations if pending). No new migration. Private local disk stores sanitized source, sample PDF and cached PNG under `resume-native/<template-id>/`. Back up this directory together with the database. In a multi-instance environment, use shared private storage and a shared lock-capable cache. Archive keeps stored templates; it removes them from selection and existing fallback behavior remains. No AI request or credit charge.

The renderer is deliberately disabled until an isolated executable is configured. PHP requires ZIP, DOM and mbstring. Linux server example (Ubuntu):

```bash
sudo apt-get install libreoffice-writer poppler-utils bubblewrap fonts-dejavu fonts-liberation
chmod +x scripts/render-native-resume.sh
```

Set in `.env`:

```dotenv
RESUME_NATIVE_RENDERER=/var/www/pm-circle/scripts/render-native-resume.sh
```

The Linux wrapper requires unprivileged user namespaces supported by the host and PHP service account, and a private temp directory under `/tmp`. It mounts only system files/fonts and the one temporary render directory, with no network. Verify actual sandbox operation under the web service account; do not remove isolation or run the application as root if it fails. Apply OS/PHP/FPM timeouts consistent with the 40-second renderer bound. Use a shared lock-capable cache (Redis recommended). Rendering currently runs on demand, not as a queue job; concurrent conversion is bounded by a lock and existing request throttles. For a production rollout under high load, move rendering into a dedicated isolated queued worker and add durable versioned render caching. The provided wrapper has not been executed in the supplied test environment.

For local Mac development only, if Docker Desktop is installed:

```bash
docker build -t pmwaypoint-native-resume:local docker/resume-native
chmod +x scripts/render-native-resume-dev.sh
```

Set `RESUME_NATIVE_RENDERER` to the absolute project path to `scripts/render-native-resume-dev.sh`. Docker Desktop must share the PHP temporary directory. Never give a production web account Docker socket access. This development runner has not been tested in the supplied environment.

```bash
php -m | grep -Ei 'zip|dom|mbstring'
php artisan optimize:clear
npm run types:check
npm run build:ssr
node --experimental-strip-types --test tests/Regression/resumeBuilderWorkspace.test.mjs
php tests/Regression/resumeNativeWord.php
php artisan test --filter=ResumeTemplateManagementTest
```

Verify on an isolated test database: sample DOCX analysis; sample PDF/thumbnail; rights checkbox; publication; member gallery; visible/hidden fields; two or more experience entries; literal braces and special characters; refreshed native preview; PDF and DOCX exports; archiving; unsupported and malicious documents; large content overflow; unauthorized access. Use the original supplied sample as a rejection test, not as a published member template. Actual integration tests require project dependencies and an isolated renderer; syntax and source-level checks are not equivalent to an application test.
