import { applicationUrl } from '@/lib/application-url';
import { useEffect, useState } from 'react';
import { examBase, type ExamQuestion } from './ExamShared';

type BatchCache = Map<number, ExamQuestion[]>;
const MAX_CACHED_BATCHES = 2;

/** Load only the block containing the selected question. No speculative prefetch. */
export function useExamQuestionBatch(attemptId: number | undefined, ids: readonly number[], index: number,
    batchSize: number, mode: 'take' | 'review', initial: ExamQuestion[] = []) {
    const scope = `${attemptId ?? 'local'}:${mode}`;
    const [store, setStore] = useState<{ scope: string; batches: BatchCache }>(() => ({
        scope, batches: new Map(initial.length ? [[0, initial]] : []),
    }));
    const [failure, setFailure] = useState<{ scope: string; start: number; message: string } | null>(null);
    const [revision, setRevision] = useState(0);
    const start = index >= 0 && index < ids.length ? Math.floor(index / batchSize) * batchSize : -1;
    const cached = store.scope === scope ? store.batches.get(start) : undefined;
    const error = failure?.scope === scope && failure.start === start ? failure.message : '';

    useEffect(() => {
        if (attemptId === undefined || start < 0 || cached) return;
        const controller = new AbortController();
        setFailure(null);
        async function load() {
            try {
                const result = await fetch(applicationUrl(`${examBase}/attempts/${attemptId}/question-batch?start=${start}&mode=${mode}`), {
                    credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
                    headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                });
                if (!result.ok) throw new Error(result.status === 409 ? 'This attempt has ended or a question is unavailable. Open the results or try again.'
                    : result.status === 403 || result.status === 401 ? 'Your session or exam access is unavailable. Sign in again.'
                    : result.status === 429 ? 'Too many requests. Please retry shortly.' : 'Could not load questions. Please retry.');
                const data = await result.json() as { start: number; questions: ExamQuestion[] };
                const expected = ids.slice(start, start + batchSize);
                if (data.start !== start || !Array.isArray(data.questions) || data.questions.length !== expected.length ||
                    data.questions.some((q, i) => q.id !== expected[i])) throw new Error('Question order did not match this attempt. Please retry.');
                if (controller.signal.aborted) return;
                setStore(previous => {
                    const batches = new Map(previous.scope === scope ? previous.batches : []);
                    batches.set(start, data.questions);
                    while (batches.size > MAX_CACHED_BATCHES) batches.delete(batches.keys().next().value!);
                    return { scope, batches };
                });
            } catch (cause) {
                if (!controller.signal.aborted) setFailure({ scope, start, message: cause instanceof Error ? cause.message : 'Could not load questions.' });
            }
        }
        void load();
        return () => controller.abort();
    }, [attemptId, scope, start, batchSize, mode, cached, ids, revision]);

    const question = cached?.[index - start];
    return { question, error, retry: () => { setFailure(null); setRevision(value => value + 1); } };
}
