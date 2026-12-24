# Free-release access and cleanup: owner sign-off checklist

This guide closes the **operational** portion of PLAN-003/004/005 and CLN-035/036/038/039/040 only when real evidence is recorded. New source protects access and includes a read-only verification command. It does not approve production records, mark them for removal, or perform cleanup. Do not invent an ID, treat a demo prefix as proof, or execute database writes on the production instance from this guide.

## 1. Prepare the approved inputs and a staging restoration

1. Obtain a current backup and prove recovery in **separate staging**. Obtain Aminul's explicit approval of exactly three course IDs and slugs, the exact post IDs (an explicitly reviewed empty list is allowed), and the guest/Free route and feature matrix. Save the decision record with the date and approval reference. Do not include other users' records, credentials, personal text or unrelated data.
2. Export the approved course's enrollment IDs and dependency/progress records securely using the existing Live Database Export Guide. Count each course's enrollments before removal. Record other genuine membership and dependency baselines separately for before/after comparison.
3. Before any authorized change, record cache generations:

   ```bash
   php8.4 artisan tinker --execute='dump(DB::table("homepage_cache_generations")->whereIn("scope",["courses","posts"])->orderBy("scope")->get(["scope","epoch","version"])->all());'
   php8.4 artisan membership:audit-free
   ```

   Keep the before snapshot privately. The latter command reports aggregate stable-Free-catalog checks and eligible versus protected/staff counts; it does not migrate users or expose their identities.
4. Use the exact release package in this restored staging environment. Ensure `PMWAYPOINT_RELEASE_STAGE=free` (default). Verify real subscriptions, dated grants, staff roles and onboarding history before and after the additive Free-catalog migration; no bulk user rewrite is necessary because eligible users without an active term resolve to Free. Verify approval before running production migrations.

## 2. Build the approved manifest

From the deployed application directory under the correct staging execution account:

```bash
umask 077
mkdir -p "$HOME/pmwaypoint-private-release-evidence"
php8.4 artisan release:audit-access-cleanup --template > "$HOME/pmwaypoint-private-release-evidence/access-cleanup.json"
```

Fill all template values **from the actual approval**, not guesses. The command requires the exact representative route and capability keys and rejects incomplete or malformed input.

- `approved_by`, `approved_at` (YYYY-MM-DD), `complete_review_confirmed` and `post_targets_reviewed`: attest to the separate signed review. These fields are an operator assertion, not an authenticated approval signature.
- `guest_visibility` and `free_visibility`: Boolean approval values for candidate navigation/page availability. These represent visibility policy, not authentication/session permission or final browser rendering. Include all representative keys and review any additional dynamic/custom menu routes separately. Actual authorization must still be exercised.
- `free_capabilities`: Boolean values for each representative effective Free capability, plus an explicit list for `courseTiers`. Visibility policy and capabilities are separate; a broad course/preview flag never authorizes a particular unapproved route. Do not weaken the release-stage AI or payment ceilings to satisfy a mismatch.
- `courses`: exactly three distinct ID/slug pairs, with their actual pre-cleanup `enrollments_before` integer (0 only after confirmed). The validator deliberately requires the soft-deleted archived row for each course to remain in the database.
- `post_ids`: exact approved unique IDs only; if review proves none need removal, enter [] and affirm `post_targets_reviewed`. The validator requires archived records, not unexplained missing rows.
- `previous_generations`: strings composed from the *actual same staging database's* earlier rows, e.g. `epoch:version` (copy the UUID and version). Command requires version advancement within the same epoch, not a reset/different instance.

The release also includes a SQLite-only migration restoring the original learning-course and user homepage cache-generation triggers lost when the December 14 foreign-key migrations rebuilt those tables. PostgreSQL is untouched. Keep the existing production trigger inventory and same-epoch version checks as independent operational evidence. No live migration was performed.

Apply approved content archival with the existing authorized workflow. Preserve genuine enrollments, progress, attachments, comments, reactions, subscriptions and staff roles. Never hard-delete blindly. Resolve discrepancies manually. For staged cache invalidation follow the existing selective cache operator checklist; no global database or Redis flush.

## 3. Run read-only verification and record evidence

```bash
umask 077
php8.4 artisan membership:audit-free
php8.4 artisan release:audit-access-cleanup --manifest="$HOME/pmwaypoint-private-release-evidence/access-cleanup.json" > "$HOME/pmwaypoint-private-release-evidence/access-cleanup-result.json"
echo "Audit exit status: $?"
```

The new command emits aggregate checks only; no identities, personal content, slugs or IDs. Exit 0 means the explicit representative policy, archived-record state, selected enrollment counts and generation advancement matched the manifest on that database. Nonzero requires review; never change the expected manifest to hide a mismatch. It does not authenticate the signer or check CDN/cache contents, all URLs, all dependent records, or actual user access. Back up and compare genuine records through independently approved before/after evidence.

## 4. Attach acceptance evidence to each row

| ID | Required remaining evidence |
|---|---|
| PLAN-003 | Approved before/after intrinsic Free, protected paid/granted, staff role and membership inventories. Confirm no genuine data changed. |
| PLAN-004 | Signed complete guest visibility/permission matrix; actual guest browser and direct-route evidence, including hidden PMP, checkout and unfinished AI/previews, allowed public content and denial of protected member/admin pages. |
| PLAN-005 | Signed complete Free capabilities and visibility matrix; real newly registered staging Free account can use the approved non-AI modules, unauthorized generation/payment remains blocked. |
| CLN-035 | Signed finished-module list; actual header/menu/footer/explore/search on desktop and mobile, guest and Free, no incomplete item; direct hidden routes denied. Custom admin-managed links additionally reviewed. |
| CLN-036 | Same-epoch generation increment after approved cleanup; selected cache path purge where needed; two fresh and warm guest/member loads show no stale approved-for-removal content. Do not flush shared caches. |
| CLN-038 | Three exact approved targets archived, preserve all genuine course dependencies and learner records, public home/catalog/search and direct course detail absent while valid course remains visible. |
| CLN-039 | Exact approved post inventory archived; genuine records, moderation history and attachments preserved. Guest and Free home/feed/search no longer returns those posts. |
| CLN-040 | Approved URL manifest linked to the removed resources and their served media, with fresh/warm direct URL 404/410 (or intended access-denied result for protected resources). Verify handling of legacy storage URLs/CDN without exposing private attachments. |

The local synthetic run verifies that a missing manifest rejects, visible/unaltered data fails the audit, approved synthetic archival plus generation changes passes, a visibility mismatch fails, and the command makes no writes. None of these results constitutes actual owner approval or production cleanup.
