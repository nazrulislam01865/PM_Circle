# Ratio-only image master data

Master Data now stores dimensionless ratios, e.g. `16:9` or `9:16`, and no pixel sizes. Equivalent ratios are normalized before unique validation (32:18 becomes 16:9). Provider pixel constraints are checked only in the image connection. Unsupported ratios remain valid catalogue entries but cannot be selected for an incompatible model. The shared picker derives the nearest compatible pixel size to the current longest edge, retains a valid existing size of the same ratio, and allows both axes to be edited proportionally. Custom ratio remains available.

The data-only migration converts all existing resolution presets in place. Where several entries express the same ratio, an existing canonical entry or first active ordered legacy entry is retained; other entries are preserved in an unexposed legacy category. No records are deleted. Saved image dimensions, credentials, labels of retained entries, and existing images are not changed. The migration's down method does not invent old resolutions; back up the database before deployment if reversal is required.

Validation (local, isolated test database):

```
php artisan migrate
node --test tests/Regression/editorialImageRatioMasterData.test.mjs tests/Regression/editorialImageConnection.test.mjs tests/Regression/editorialCredentialRoutingAndLayout.test.mjs
php tests/Regression/EditorialImageRatioCheck.php
php tests/Regression/ImageModelCatalogueCheck.php
php artisan test --filter=EditorialImageRatioMasterDataTest
npm run types:check
npm run build:ssr
php artisan optimize:clear
```

The previous password-login and image credential changes are retained. No live AI call is needed to migrate the ratios. Full Laravel tests and build require installed dependencies.
