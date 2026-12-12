import { applicationUrl } from '@/lib/application-url';
import { CheckCircle2, CircleAlert, LoaderCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from './WorkspaceShared';
import { useDiagnosticTest } from './useDiagnosticTest';

export type Diagnostic = { connected: boolean; pending: boolean; request_id?: string; message: string; code?: string | null };

/** Runs the existing budgeted synthetic diagnostic, not a member review. */
export function ReviewConnectionTest({ code, enabled, label = 'Test operation', compact = false, onDiagnostic }: { code: string; enabled: boolean; label?: string; compact?: boolean; onDiagnostic?: (result: Diagnostic | null) => void }) {
    const { busy, retrySeconds, begin, finish, rateLimited } = useDiagnosticTest();
    const [result, setResult] = useState<Diagnostic | null>(null);
    const [error, setError] = useState('');
    const request = useRef<AbortController | null>(null);
    useEffect(() => () => request.current?.abort(), []);
    async function test() {
        if (!begin()) return;
        const abort = new AbortController(); request.current = abort;
        let timedOut = false;
        const timer = window.setTimeout(() => { timedOut = true; abort.abort(); }, 180_000);
        const incomplete = (code: string, message: string) => { const value = {connected:false,pending:false,code,message}; setResult(value); onDiagnostic?.(value); };
        setError(''); setResult(null); onDiagnostic?.({connected:false,pending:true,message:'Checking the saved connection.'});
        const path = `/admin/ai/feature-connection/${code}`;
        try {
            const response = await fetch(applicationUrl(path), { method: 'POST', credentials: 'same-origin', signal: abort.signal, headers: { Accept: 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '', 'X-Requested-With': 'XMLHttpRequest' } });
            if (rateLimited(response)) { incomplete('TEST_STATUS_UNAVAILABLE', 'Connection test limit reached. Retry after the cooldown.'); return; }
            if (!response.ok) throw new Error(`Unable to check connection (${response.status}).`);
            let next: Diagnostic = await response.json(); if (abort.signal.aborted && !timedOut) return; setResult(next); onDiagnostic?.(next);
            for (let i = 0; next.pending && next.request_id && i < 60 && !abort.signal.aborted; i++) {
                await new Promise(resolve => setTimeout(resolve, 3000));
                if (abort.signal.aborted) break;
                const poll = await fetch(applicationUrl(`${path}/${encodeURIComponent(next.request_id)}`), { credentials: 'same-origin', cache: 'no-store', signal: abort.signal, headers: { Accept: 'application/json' } });
                if (rateLimited(poll)) { incomplete('TEST_STATUS_UNAVAILABLE', 'Status check is rate limited. The existing test may still be running.'); return; }
                if (!poll.ok) throw new Error(`Unable to check status (${poll.status}).`);
                next = await poll.json(); if (abort.signal.aborted && !timedOut) return; setResult(next); onDiagnostic?.(next);
            }
            if (timedOut || next.pending) incomplete('TEST_WAIT_EXPIRED', 'The test is still pending. Check the AI queue or test again to resume the request.');
        } catch (e) {
            if (timedOut) incomplete('TEST_WAIT_EXPIRED', 'The browser stopped waiting. Check the AI queue or test again to resume the request.');
            else if (!abort.signal.aborted) { const message = e instanceof Error ? e.message : 'Connection test failed.'; setError(message); incomplete('TEST_STATUS_UNAVAILABLE', message); }
        } finally { window.clearTimeout(timer); if (timedOut || !abort.signal.aborted) finish(); }
    }
    if (compact) return <div className="pm-ai-compact-test"><Button disabled={!enabled || busy || retrySeconds > 0} onClick={() => void test()}>{busy ? 'Testing…' : retrySeconds ? `Retry in ${retrySeconds}s` : label}</Button>{(busy || (!onDiagnostic && result) || error || retrySeconds>0)&&<div className={`pm-ai-test-feedback ${error||retrySeconds>0||(!busy&&result&&!result.connected)?'is-error':!busy&&result?.connected?'is-success':''}`} role={error?'alert':'status'}>{busy?<LoaderCircle className="animate-spin" aria-hidden="true"/>:result?.connected&&!error&&!retrySeconds?<CheckCircle2 aria-hidden="true"/>:<CircleAlert aria-hidden="true"/>}<div><strong>{busy?'Checking connection':error?'Test failed':retrySeconds>0?'Retry shortly':result?.connected?'Connection verified':'Connection needs attention'}</strong><p>{error || (retrySeconds>0?`Please wait ${retrySeconds} seconds before testing again.`:result?.message ?? 'Running a test using your saved settings.')}</p>{!busy&&result?.code&&!result.connected&&<small>{result.code}</small>}</div></div>}</div>;
    return <div className="pm-admin-field"><Button disabled={!enabled || busy || retrySeconds > 0} onClick={() => void test()}>{busy ? 'Testing…' : retrySeconds ? `Retry in ${retrySeconds}s` : label}</Button>{result && <small role="status">{result.message}{result.code && !result.pending ? ` (${result.code})` : ''}</small>}{error && <small className="pm-admin-error" role="alert">{error}</small>}</div>;
}
