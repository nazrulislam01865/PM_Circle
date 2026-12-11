import { applicationUrl } from '@/lib/application-url';
import { useEffect, useState } from 'react';
import { interviewApi, type InterviewAnswer } from './types';

/** Poll only the member-owned saved answer while its central AI request is pending. */
export function useInterviewEvaluation(url: string, answer: InterviewAnswer | undefined, onAnswer: (answer: InterviewAnswer) => void) {
    const [error, setError] = useState('');
    const pending = answer?.status === 'pending';
    const revision = answer?.revision;
    const requestId = answer?.ai_review?.request_id;
    const [checking, setChecking] = useState(false);
    const check = async () => {
        setChecking(true); setError('');
        try {
            const response = await interviewApi<{answer: InterviewAnswer | null}>(url);
            if (response.answer?.revision === revision && response.answer) onAnswer(response.answer);
        } catch { setError('Unable to check evaluation. Please try again.'); }
        finally { setChecking(false); }
    };
    useEffect(() => {
        setError('');
        if (!pending || !requestId) return;
        let active = true; let attempts = 0; let timer: ReturnType<typeof setTimeout>;
        const abort = new AbortController();
        const poll = async () => {
            try {
                const response = await fetch(applicationUrl(url), {headers: {Accept: 'application/json'}, credentials: 'same-origin', cache: 'no-store', signal: abort.signal});
                if (!response.ok) throw new Error('Status unavailable');
                const data: {answer: InterviewAnswer | null} = await response.json();
                if (!active) return;
                if (!data.answer || data.answer.revision !== revision) { setError('This answer changed. Reload the page.'); return; }
                onAnswer(data.answer);
                if (data.answer.status === 'pending') {
                    if (++attempts < 60) timer = setTimeout(poll, 3000);
                    else setError('Evaluation is still pending. Check status to continue.');
                }
            } catch { if (active) setError('Unable to check evaluation. Use Check status to retry.'); }
        };
        timer = setTimeout(poll, 1500);
        return () => { active = false; abort.abort(); clearTimeout(timer); };
    // A stable answer revision/request identifies the single active polling loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url, pending, revision, requestId]);
    return {pending, checking, error, check};
}
