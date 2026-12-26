import { Globe } from 'lucide-react';
import { useState } from 'react';
import { applicationUrl } from '@/lib/application-url';
import { loadedLanguage } from '@/lib/i18n';
import '@/../css/pm-language.css';

/** One tap to the other language. Its name is written in that language, so its readers recognise it. */
export function LanguageSwitcher() {
    const [busy, setBusy] = useState(false);
    const next = loadedLanguage() === 'bn' ? { code: 'en', name: 'English', action: 'Read this website in English' } : { code: 'bn', name: 'বাংলা', action: 'ওয়েবসাইটটি বাংলায় পড়ুন' };
    async function change() {
        setBusy(true);
        const response = await fetch(applicationUrl('/language'), {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '',
            },
            body: JSON.stringify({ language: next.code }),
        }).catch(() => null);
        // An expired session (419) also needs a fresh page before the choice can be saved.
        if (response?.ok || response?.status === 419) window.location.reload();
        else setBusy(false);
    }
    return <button type="button" className="pm-language-switcher" lang={next.code} translate="no" aria-label={next.action} title={next.action} disabled={busy} onClick={() => void change()}>
        <Globe size={18} aria-hidden="true"/><span>{next.name}</span>
    </button>;
}
