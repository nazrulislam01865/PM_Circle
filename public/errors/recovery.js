(() => {
    'use strict';
    const panel = document.querySelector('[data-pm-error-page]');
    if (!panel) return;
    const brand = panel.querySelector('[data-error-brand]');
    const image = brand?.querySelector('img');
    const name = brand?.querySelector('strong');
    const fallback = () => {
        if (!image || !name) return;
        image.className = 'pm-error-symbol';
        image.alt = '';
        name.hidden = false;
        if (image.getAttribute('src') !== '/images/branding/pmwaypoint.png') image.src = '/images/branding/pmwaypoint.png';
    };
    image?.addEventListener('error', fallback);
    if (image?.complete && !image.naturalWidth) fallback();
    if (document.body.dataset.errorStatic !== 'true') return;
    // Only static gateway pages need this optional local branding snapshot. No PHP or API call.
    fetch('/storage/error-branding.json', { credentials: 'same-origin', cache: 'no-cache' })
        .then(response => response.ok ? response.json() : null)
        .then(branding => {
            if (!image || !name || !branding?.custom_logo || !/^\/storage\/branding\/[A-Za-z0-9_-]+\.(png|jpe?g|webp)$/.test(branding.logo_url)) return;
            image.className = 'pm-error-wordmark';
            image.alt = 'PMwaypoint';
            name.hidden = true;
            image.src = branding.logo_url;
        }).catch(() => {});
    // All recovery actions are normal GET links; never replay a failed form submission.
    const sameOriginPath = value => {
        try { const target = new URL(value); return target.origin === location.origin && !target.pathname.startsWith('//') && !target.pathname.includes('\\') ? target.pathname + target.search : '/'; }
        catch { return '/'; }
    };
    const retry = location.pathname.startsWith('/errors/') ? '/' : sameOriginPath(location.href);
    for (const link of panel.querySelectorAll('[data-error-action]')) {
        const action = link.dataset.errorAction;
        if (['retry', 'refresh', 'check', 'later'].includes(action)) link.href = retry;
        if (action === 'back') link.href = sameOriginPath(document.referrer);
    }
})();
