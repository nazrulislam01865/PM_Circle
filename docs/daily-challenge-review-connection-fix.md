# Daily Challenge: test generation, answer review and image access

Based on Archive 6(1).zip.

- Challenges > Drafts: Generate test drafts creates one private draft per click using the existing queued generation flow. The test-count control and Generate for date remain removed. Existing manual creation and one-click release stay unchanged.
- Setup > AI & fallback: separate generation and answer-review connection panels. Assign and save a supported priced text model and API credential in the review panel, then test the saved operation. Enable automatic reviews, configure the daily per-member limit and save review settings. The review is independent of editorial automation; the global AI gateway remains required. Scores are still calculated from the approved ten-point rubric. Top-level answers are evaluated, not replies.
- Setup > Run history > Answer reviews: shows response ID, latest request ID, model, status, score and safe failure codes where available. New admission/execution failures persist on the response. Old requests are looked up only for the visible page; no raw member content or credentials are exposed. Existing failed responses are not automatically retried. Use the audited single-response recovery command after fixing configuration.
- Image generation: selected model and aspect ratio remain authoritative. The existing Responses image tool is used for compatible general-purpose OpenAI models, with no app-selected renderer. A provider permission denial requires enabling the correct project/endpoint access outside this app. The new diagnostic logs model, endpoint, HTTP status, safe failure code and provider request ID when available. No raw upstream error body or secret is logged by this diagnostic.

## Apply

Back up the database and source code. From the project root, extract the patch, run `php artisan migrate`, clear caches, run the focused tests, typecheck and build, and restart the AI queue workers (and Horizon if used).

## Verification

26 focused Node source-regression assertions passed, 23 standalone image protocol/routing assertions and 41 standalone template assertions passed. All changed PHP and TSX files passed syntax checks. Laravel feature tests were added but cannot execute without the installed Composer dependencies; PostgreSQL migration, browser rendering, production build and real API calls remain unverified here. Verify the saved review and image connections with the real configured project before publishing.
