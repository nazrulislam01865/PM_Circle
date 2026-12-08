<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title><?= (int) $page['status'] ?> - <?= htmlspecialchars($page['title'], ENT_QUOTES, 'UTF-8') ?> | PMwaypoint</title>
    <link rel="icon" href="/favicon.svg">
    <link rel="stylesheet" href="/errors/theme.css">
    <script src="/errors/recovery.js" defer></script>
</head>
<body data-error-static="<?= ! empty($static) ? 'true' : 'false' ?>">
<?php require __DIR__.'/panel.php'; ?>
</body>
</html>
