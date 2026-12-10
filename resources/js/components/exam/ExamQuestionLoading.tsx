import { Skeleton } from '@/components/ui/skeleton';

export function ExamQuestionLoading({ error = '', onRetry }: { error?: string; onRetry?: () => void }) {
    return <div className="pm-exam-question-main pm-exam-question-loading" aria-busy={!error}>
        {error ? <div role="alert"><p>{error}</p><button className="btn secondary small" type="button" onClick={onRetry}>Retry loading questions</button></div>
            : <div role="status"><p>Loading question…</p><Skeleton className="h-5 w-full"/><Skeleton className="h-5 w-3/4"/>
                {[0, 1, 2, 3].map(row => <Skeleton key={row} className="h-10 w-full"/>)}</div>}
    </div>;
}
