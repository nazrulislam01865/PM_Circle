# Editorial image connection

Career Trends and Daily Challenge share one dedicated OpenAI image connection, independent of their text model and provider. The existing image generation job, private/public storage workflow and metering are reused. The fixed image model is `gpt-image-2.5-flare`, with 1536x864 medium WebP covers.

## Configure later

1. Apply migrations to register the new `editorial_image_api_key` slot. No new table is required.
2. In AI Workspace > Models, approve the image model's current text input and image output prices. The existing editorial, global and credential budgets apply. The existing per-request reservation is configured by `PM_AI_DAILY_COVER_BUDGET_HOLD_USD`.
3. In either feature's Cover image settings, select Manage connection. Add an image API key, save it, explicitly test it (paid low-quality synthetic image), and activate it. Test and activate will perform a paid test if a recent successful test is unavailable. Routine bulk health checks skip image keys. Alternatively set `OPENAI_EDITORIAL_IMAGE_API_KEY` on the server and refresh configuration and workers. The environment route requires an active default OpenAI provider and no assigned registry credential. Never put keys in source files.
4. Enable cover generation independently for each feature only when ready. Existing settings are preserved. If a feature has cover generation enabled, its existing publication guard continues to wait for a ready cover. Leave both switches off until configured if text-only publication should continue.
5. Scheduler commands pick up eligible unpublished drafts. No image job is queued or claimed when the dedicated connection or pricing is absent. Previous confirmed failed covers may be explicitly retried with `php artisan daily-challenge:retry-cover DRAFT_ID` (add `--trend` for Trends). Unknown provider outcomes must be reconciled, not replayed.

The key is managed through the existing encrypted credential registry; no key is provided in this update. Configuration status does not guarantee actual provider access or budget availability. An image test is a real metered request and may time out; unknown outcomes are held for reconciliation.
