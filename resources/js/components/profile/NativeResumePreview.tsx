import { useEffect, useRef, useState } from 'react';
import { Download, FileDown, FileText, Maximize, Minimize, Palette, RefreshCw } from 'lucide-react';
import { applicationUrl } from '@/lib/application-url';
import type { ResumeFields } from './ResumeDraftPreview';
import type { ResumeDocument } from './resumeFieldSchema';
import type { ResumeBuilderTemplate } from './resumeBuilderTemplates';
import { ResumeIconButton } from './ResumeIconButton';

export function nativeTemplateAsset(id: string, asset: 'thumbnail' | 'sample', admin = false) {
    return applicationUrl(`${admin ? '/admin/resume-templates' : '/dashboard/resume-assistant/templates'}/${encodeURIComponent(id)}/assets/${asset}`);
}

export function NativeResumePreview({ data, document: cv, template, onTemplate, onFullscreen, onExport, onWordExport, fullscreen = false, exportDisabled = false, controlsDisabled = false }: {
    data: ResumeFields; document: ResumeDocument; template: ResumeBuilderTemplate; onTemplate?: () => void; onFullscreen?: () => void; onExport?: () => void; onWordExport?: () => void; fullscreen?: boolean; exportDisabled?: boolean; controlsDisabled?: boolean;
}) {
    const snapshot = JSON.stringify({ name: data.name, email: data.email, role: data.role, location: data.location, summary: data.summary, document: cv, template_id: template.id, format: 'pdf' });
    const latest = useRef(snapshot); latest.current = snapshot;
    const request = useRef<AbortController | null>(null);
    const objectUrl = useRef('');
    const [url, setUrl] = useState('');
    const [rendered, setRendered] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function refresh() {
        if (request.current) return;
        const controller = new AbortController(); request.current = controller;
        const body = latest.current; setBusy(true); setError('');
        const timeout = window.setTimeout(() => controller.abort(), 45000);
        try {
            const result = await fetch(applicationUrl('/dashboard/resume-assistant/export'), {
                method: 'POST', body, credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' },
            });
            if (!result.ok || !result.headers.get('content-type')?.includes('application/pdf')) {
                const failure = await result.json().catch(() => null);
                throw new Error(failure?.errors?.template?.[0] ?? failure?.message ?? 'Unable to render this Word template. Please try again.');
            }
            const blob = await result.blob();
            if (controller.signal.aborted) return;
            if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
            objectUrl.current = URL.createObjectURL(blob); setUrl(objectUrl.current); setRendered(body);
        } catch (exception) {
            if (request.current === controller) setError(exception instanceof Error && exception.name !== 'AbortError' ? exception.message : 'Preview rendering timed out. Try again.');
        } finally {
            window.clearTimeout(timeout);
            if (request.current === controller) { request.current = null; setBusy(false); }
        }
    }
    useEffect(() => {
        // A native Word document is expensive to render. Render once on selection,
        // and let the member explicitly refresh after editing (no per-keystroke jobs).
        void refresh();
        return () => { const active = request.current; request.current = null; active?.abort(); if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); objectUrl.current = ''; };
        // This component is keyed by the template id by its parent.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <section className="pm-resume-builder-card pm-resume-preview-card pm-resume-native-preview">
        <header className="pm-resume-builder-row"><h3><FileText aria-hidden="true"/> {fullscreen ? 'Résumé preview' : 'Word layout preview'}</h3><span className="pm-resume-builder-meta">{template.name}</span></header>
        <div className="pm-resume-preview-controls">
            <button type="button" className="pm-button pm-button-outline" disabled={busy || controlsDisabled} onClick={() => void refresh()}><RefreshCw aria-hidden="true" className={busy ? 'animate-spin' : ''}/>{busy ? 'Rendering…' : 'Refresh preview'}</button>
            {onTemplate && <ResumeIconButton label="Choose template" onClick={onTemplate} disabled={controlsDisabled}><Palette aria-hidden="true"/></ResumeIconButton>}
            {onFullscreen && <ResumeIconButton label={fullscreen ? 'Return to editor' : 'Fullscreen preview'} onClick={onFullscreen} disabled={controlsDisabled}>{fullscreen ? <Minimize aria-hidden="true"/> : <Maximize aria-hidden="true"/>}</ResumeIconButton>}
            {onExport && <ResumeIconButton label="Export PDF" onClick={onExport} disabled={exportDisabled}><Download aria-hidden="true"/></ResumeIconButton>}
            {onWordExport && <button type="button" className="pm-button pm-button-outline" onClick={onWordExport} disabled={exportDisabled}><FileDown aria-hidden="true"/> Word résumé</button>}
            <span className="pm-resume-builder-meta" role="status">{busy ? 'Rendering your résumé' : rendered !== snapshot ? 'Refresh to see recent changes' : 'Preview up to date'}</span>
        </div>
        {error && <p className="pm-error" role="alert">{error}</p>}
        <div className="pm-resume-paper-viewport pm-resume-native-viewport">
            {url ? <><iframe title={`Word preview: ${template.name}`} src={url} className="pm-resume-native-pdf"/><a className="pm-resume-suggest" href={url} target="_blank" rel="noopener noreferrer">Open preview in a new tab</a></> : <p className="pm-resume-builder-meta" role="status">{busy ? 'Preparing the original Word design…' : 'Refresh preview to render the document.'}</p>}
        </div>
    </section>;
}
