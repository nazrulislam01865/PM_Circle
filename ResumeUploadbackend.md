# Option A --- DOCX Template Compatibility Plan

**Project:** PMwaypoint\
**For:** Codex and Claude Code\
**Goal:** Prepare a compatible copy of the uploaded resume template and
publish it as a new immutable version without changing the original
DOCX.

## Core rules

-   Keep the original uploaded DOCX byte-for-byte unchanged.
-   Prepare and upload a separate compatible DOCX copy.
-   Do not recreate the document with HTML or redesign it
    programmatically.
-   Do not silently remove unsupported content or bypass compatibility
    checks.
-   Use ordinary Word paragraphs, tables, table-cell shading and
    borders.
-   Remove unsupported floating grouped shapes, anchored objects and
    legacy VML drawings from the adapted copy.
-   Keep candidate-editable content in ordinary paragraphs or table
    cells.
-   Reuse the existing `ResumeDocument` schema, `NativeWordTemplate.php`
    and `NativeWordRender.php` where appropriate.
-   Published template versions and their manifests must be immutable.
-   Inspect the actual repository and follow `AGENTS.md` and `CLAUDE.md`
    before changing code. Do not assume class names, routes or behaviour
    without verification.

------------------------------------------------------------------------

## Phase 1 --- Prepare the compatible DOCX

**Owner: Administrator / template designer**

1.  Keep the original DOCX unchanged and create a separate working copy
    in Microsoft Word.
2.  Use **Home → Select → Selection Pane** to identify floating objects.
3.  Record the purpose of the full-page grouped background and its
    component shapes.
4.  Move any meaningful text inside shapes or text boxes into normal
    paragraphs or table cells.
5.  Remove the unsupported floating grouped background, anchored objects
    and legacy VML drawings from the working copy.
6.  Rebuild the visual layout using:
    -   Word tables for columns and structured content;
    -   table-cell shading for background panels;
    -   paragraph or table borders for separators;
    -   ordinary paragraph styles for names, roles and section headings;
    -   inline PNG/JPEG images only when decorative images are needed.
7.  Keep experience, education, skills, awards and contact information
    in supported paragraphs or table cells.
8.  Save the result as a separate DOCX, for example
    `resume-template-compatible-v2.docx`.

Do not use floating text boxes, anchored pictures, grouped drawing
objects, VML shapes or candidate portraits in this adapted template.

**Deliverable:** A separate adapted DOCX. The original remains available
and unchanged.

------------------------------------------------------------------------

## Phase 2 --- Inspect, analyse and validate the adapted DOCX

**Owner: Codex / Claude Code**

### Repository audit first

Inspect the existing upload → analysis → preview → publication → export
flow. Verify the current implementations of:

-   `NativeWordTemplate.php`
-   `NativeWordRender.php`
-   `ResumeDocument.php`
-   template models, controllers, routes and storage
-   DOCX package inspection and compatibility analysis
-   admin template UI and member export
-   relevant tests

Confirm whether analysis or preview currently modifies the original
upload. Identify the smallest safe changes; preserve existing contracts.

### Implementation requirements

1.  Store the adapted DOCX as a new source version with its own SHA-256
    hash. Never overwrite the original.
2.  Inspect OOXML structures and distinguish:
    -   ordinary paragraphs, runs and tables;
    -   inline images;
    -   anchored drawings and grouped shapes;
    -   text boxes;
    -   VML objects;
    -   package parts, relationships, custom XML and metadata.
3.  Do not treat every `w:drawing` as an image or every unknown package
    part as an attachment.
4.  Classify findings as:
    -   `supported` --- safe to analyse and render;
    -   `review_required` --- requires administrator review;
    -   `unsupported` --- block publication;
    -   `invalid` --- reject the package.
5.  Report the actual object or package part, its location, reason and
    corrective action.
6.  Detect resume sections, map fields to the existing `ResumeDocument`
    schema and identify repeatable sections.
7.  Generate a versioned manifest tied to the adapted DOCX SHA-256.
    Validate anchors and mappings against that exact source.
8.  Do not require placeholders in the Word document.
9.  Preserve supported package parts and relationships in the temporary
    rendering copy. Never silently strip content.

### Tests

-   Original source hash remains unchanged after upload, analysis and
    preview.
-   Adapted DOCX has valid ZIP/OOXML structure.
-   Floating drawings, grouped shapes, text boxes and VML are classified
    correctly.
-   Harmless metadata is not blindly rejected.
-   Sections, field mappings and repeat blocks are detected.
-   Invalid packages, unsafe relationships, stale anchors and hash
    mismatches fail safely.

**Deliverable:** A valid analysis report, compatibility report and
version-specific manifest.

------------------------------------------------------------------------

## Phase 3 --- Preview, approve and publish

**Owner: Codex / Claude Code, with administrator approval**

1.  Generate a sample from a temporary copy of the adapted DOCX.
2.  Fill supported fields and clone supported paragraph groups or table
    rows for repeatable entries.
3.  Test short and long candidate data, multiple experience/education
    records, empty optional sections and page overflow.
4.  Validate the generated DOCX.
5.  Convert the sample to PDF using the existing isolated LibreOffice
    workflow.
6.  Review page breaks, columns, text wrapping, spacing, shading,
    borders, missing content, overlap and clipping.
7.  Show the administrator the compatibility findings, field mappings
    and sample preview.
8.  Block publication if there are unsupported structures, invalid
    mappings, hash mismatches or failed rendering checks.
9.  Require administrator approval before publication.
10. Publish the adapted DOCX as a new immutable version. Keep the
    original and previous versions available for rollback.
11. Verify that member export uses the published version and its
    matching manifest.

### Tests

-   Short and long candidate content renders without unacceptable
    overflow.
-   Multiple repeatable entries render correctly.
-   Empty sections follow the existing explicit empty-section policy.
-   DOCX and PDF outputs are valid.
-   Publication is blocked when required checks fail.
-   Published versions cannot be modified in place.
-   Existing built-in templates, member workflows and exports still pass
    regression tests.

**Deliverable:** An approved and published compatible template version,
with the original preserved.

------------------------------------------------------------------------

## Workflow

``` mermaid
flowchart TD
    A["Preserve original DOCX"] --> B["Create working copy in Word"]
    B --> C["Remove floating groups and VML"]
    C --> D["Rebuild with paragraphs, tables, shading and borders"]
    D --> E["Upload as new version"]
    E --> F["OOXML analysis and field mapping"]
    F --> G["Generate manifest and compatibility report"]
    G --> H["Render sample DOCX/PDF"]
    H --> I{"Validation and admin approval pass?"}
    I -->|No| J["Show findings; correct adapted copy"]
    J --> B
    I -->|Yes| K["Publish immutable version"]
```

## Completion criteria

-   [ ] Original DOCX is byte-for-byte unchanged.
-   [ ] Adapted DOCX uses supported Word structures.
-   [ ] No unsupported floating grouped drawings or VML remain in the
    adapted file.
-   [ ] Meaningful text and section content are preserved.
-   [ ] Adapted source has its own SHA-256 and manifest.
-   [ ] Compatibility analysis and sample rendering pass.
-   [ ] Long and repeated candidate content is tested.
-   [ ] Administrator approves the preview before publication.
-   [ ] New version is immutable and rollback remains possible.
-   [ ] Existing resume builder and export tests pass.

## Instructions for Codex and Claude Code

Work in the three phases above. Start by auditing the current repository
and report the existing flow, relevant files, source-mutation risks and
tests. Then implement only the necessary application changes.

Do not start by rewriting the renderer or admin interface. Make small
changes, add focused tests, run the relevant checks and report the
actual results. Do not claim tests passed unless they were run.

**Principle: The administrator adapts the Word design; the application
analyses, validates and renders it. Preserve the original and never
bypass a compatibility failure to publish a template.**
