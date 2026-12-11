<?php
$e = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$icons = [
    'home' => '<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
    'back' => '<path d="m12 5-7 7 7 7M5 12h14"/>',
    'user' => '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2z"/>',
    'refresh' => '<path d="M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5M4 16a8 8 0 0 0 14 2l3-3m0 5v-5h-5"/>',
    'clock' => '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
];
?>
<main class="pm-error-screen" data-pm-error-page="<?= $e($page['status']) ?>">
    <article class="pm-error-card" aria-labelledby="pm-error-title">
        <a class="pm-error-brand" href="<?= $e($page['homeUrl'] ?? '/') ?>" aria-label="PMwaypoint home" data-error-brand>
            <img src="<?= $e($page['branding']['logo_url']) ?>" alt="<?= $page['branding']['custom_logo'] ? $e($page['branding']['name']) : '' ?>" class="<?= $page['branding']['custom_logo'] ? 'pm-error-wordmark' : 'pm-error-symbol' ?>">
            <strong <?= $page['branding']['custom_logo'] ? 'hidden' : '' ?>><?= $e($page['branding']['name']) ?></strong>
        </a>
        <div class="pm-error-copy">
            <span class="pm-error-code"><?= $e($page['status']) ?></span>
            <h1 id="pm-error-title"><?= $e($page['title']) ?></h1>
            <p><?= $e($page['description']) ?></p>
        </div>
        <img class="pm-error-art" src="<?= $e($page['illustration']) ?>" alt="" width="226" height="190">
        <nav class="pm-error-actions" aria-label="Recovery actions">
            <?php foreach ($page['actions'] as $index => $action): ?>
                <a class="pm-error-button<?= $index === 0 ? ' pm-error-primary' : '' ?>" href="<?= $e($action['href']) ?>" data-error-action="<?= $e($action['key']) ?>">
                    <?php if ($action['icon']): ?>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><?= $icons[$action['icon']] ?></svg>
                    <?php endif; ?>
                    <?= $e($action['label']) ?>
                </a>
            <?php endforeach; ?>
        </nav>
    </article>
</main>
