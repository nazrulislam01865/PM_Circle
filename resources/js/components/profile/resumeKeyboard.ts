import { useEffect, useRef, type KeyboardEvent } from 'react';

const fields = 'input:not([type="hidden"]):not([type="file"]):not(:disabled),textarea:not(:disabled),[role="combobox"]:not(:disabled)';

/** Enter in a single-line field moves to the next one. Text areas, buttons and the dropdown keep their own Enter. */
export function focusNextField(event: KeyboardEvent<HTMLElement>) {
    const target = event.target;
    // isComposing: Enter is still confirming a Bangla (or other IME) word.
    if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
    if (!(target instanceof HTMLInputElement) || target.type === 'checkbox') return;
    event.preventDefault();
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>(fields)];
    all[all.indexOf(target) + 1]?.focus();
}

/** Ctrl+S / Cmd+S saves the draft while the editor form is on screen, instead of saving the web page. */
export function useSaveShortcut(save: () => void) {
    const latest = useRef(save);
    useEffect(() => { latest.current = save; });
    useEffect(() => {
        const onKey = (event: globalThis.KeyboardEvent) => {
            if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 's') return;
            if (!document.querySelector('.pm-resume-form-scroll')) return;
            event.preventDefault();
            if (!event.repeat) latest.current();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);
}
