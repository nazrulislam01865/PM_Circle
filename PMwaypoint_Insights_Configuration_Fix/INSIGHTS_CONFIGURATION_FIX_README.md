# PMwaypoint Insights configuration fix

## What changed

- Replaced the prototype-wide `ai` save payload with an audited, section-specific configuration contract.
- Loads previously saved values into the nine configuration tabs and stores each section independently.
- Returns validation errors to the matching field and renders them directly below that field.
- Converts UI values into the existing canonical Insights generation settings with correct booleans, strings, integers and arrays.
- Reuses the secured Career Trends/Daily Challenge AI workspace connection controls and shared editorial-image connection.
- Applies saved research, topic, writing, quality, cover and schedule settings to new Insights generation snapshots.
- Adds bounded JSON validation, transactional locking, audit logging and regression coverage.
- Keeps optional RSS feeds and publisher-domain leads connected to the existing research pipeline.

No database migration is required. The richer configuration is stored in the existing `career_trend_settings.settings` JSON value.

## Deploy

Copy the folders in this package over the project root, preserving paths, then run:

```bash
cd /var/www/pm-circle

php artisan optimize:clear

npm ci
npm run types:check
npm run build

php artisan test --filter=CareerTrendSettingsTest
node --test tests/Regression/insightsConfigurationPersistence.test.mjs \
  tests/Regression/insightsReportReviewPage.test.mjs \
  tests/Regression/insightsSettingsEnforcement.test.mjs

php artisan queue:restart
sudo systemctl reload php8.4-fpm
sudo systemctl reload nginx
```

If production dependencies are installed without development packages, run the tests before the production `composer install --no-dev --optimize-autoloader` step.

## Verification

1. Open each Insights configuration tab and save it once.
2. Confirm invalid values appear immediately under the matching field.
3. Reload the page and confirm the saved values remain.
4. In **AI Connections & Budgets**, verify the existing saved generation connection and shared image connection.
5. Generate a private test Insight and inspect its stored request snapshot for the saved topics, exclusions, freshness, writing, quality and cover guidance.
6. Enable scheduled draft generation only after the connection test and private draft review pass.
