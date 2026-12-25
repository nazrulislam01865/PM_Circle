(() => {
    'use strict';

    const clock = document.querySelector('[data-launch-at]');
    const deadline = Date.parse(clock.dataset.launchAt);
    const nodes = ['days', 'hours', 'mins', 'secs'].map(id => document.getElementById(id));
    let timer;

    function tick() {
        const seconds = Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : 0;
        const values = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
        nodes.forEach((node, index) => {
            const value = String(values[index]).padStart(2, '0');
            if (node.textContent !== value) node.textContent = value;
        });
        if (seconds === 0 && timer) {
            clearInterval(timer);
            timer = undefined;
        }
    }

    function synchronizeClock() {
        clearInterval(timer);
        timer = undefined;
        tick();
        if (!document.hidden && Number.isFinite(deadline) && Date.now() < deadline) timer = setInterval(tick, 1000);
    }

    synchronizeClock();
    document.addEventListener('visibilitychange', synchronizeClock);

    const filters = document.querySelectorAll('[data-filter]');
    const features = document.querySelectorAll('.feature');
    filters.forEach(button => button.addEventListener('click', () => {
        filters.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
        features.forEach(card => {
            card.hidden = button.dataset.filter !== 'all' && button.dataset.filter !== card.dataset.type;
        });
    }));

    const form = document.getElementById('launch-form');
    const status = document.getElementById('form-status');
    const submit = form.querySelector('button[type="submit"]');
    const originalLabel = submit.textContent;
    const fields = ['name', 'profession', 'email'];
    let pending = false;

    function showStatus(message, isError = false) {
        status.dataset.state = isError ? 'error' : 'success';
        status.textContent = message;
    }

    function showErrors(errors = {}) {
        let firstInvalid;
        fields.forEach(name => {
            const input = form.elements.namedItem(name);
            const error = document.getElementById(`${name}-error`);
            const message = Array.isArray(errors[name]) ? errors[name][0] : '';
            error.textContent = message || '';
            error.hidden = !message;
            input.setAttribute('aria-invalid', String(Boolean(message)));
            if (message && !firstInvalid) firstInvalid = input;
        });
        if (firstInvalid) firstInvalid.focus();
    }

    // The real HTML form remains usable without JavaScript. With JS enabled,
    // submit once, retain values on errors, and avoid reloading the whole page.
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (pending) return;
        pending = true;
        submit.disabled = true;
        submit.textContent = 'Submitting...';
        form.setAttribute('aria-busy', 'true');
        showErrors();
        showStatus('');
        const aborter = new AbortController();
        const timeout = setTimeout(() => aborter.abort(), 20000);
        try {
            const response = await fetch(form.action, {
                method: 'POST',
                headers: { Accept: 'application/json' },
                body: new FormData(form),
                credentials: 'same-origin',
                signal: aborter.signal,
            });
            const isJson = (response.headers.get('content-type') || '').includes('application/json');
            const data = isJson ? await response.json() : {};
            if (response.ok && isJson && typeof data.message === 'string') {
                form.reset();
                fields.forEach(name => { form.elements.namedItem(name).value = ''; });
                showStatus(data.message);
            } else if (response.status === 422) {
                showErrors(data.errors);
                showStatus('Please check the highlighted fields and try again.', true);
            } else if (response.status === 429) {
                showStatus('Too many requests. Please wait a few minutes before trying again.', true);
            } else if (response.status === 419) {
                showStatus('Your session has expired. Refresh this page and try again.', true);
            } else {
                showStatus('We could not save your request right now. Please try again shortly.', true);
            }
        } catch {
            showStatus('We could not connect. Please check your connection and try again.', true);
        } finally {
            clearTimeout(timeout);
            pending = false;
            submit.disabled = false;
            submit.textContent = originalLabel;
            form.removeAttribute('aria-busy');
        }
    });
})();
