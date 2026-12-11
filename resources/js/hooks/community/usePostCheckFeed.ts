import { applicationUrl } from '@/lib/application-url';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PostCheckFeedData } from '@/components/community/PostCheckCard';

/** Refresh historical private posts only after explicit member actions. */
export function usePostCheckFeed(initialChecks: PostCheckFeedData, onCompleted: () => void) {
    const [postChecks, setPostChecks] = useState<PostCheckFeedData>(initialChecks);
    const checkRequest = useRef<AbortController | null>(null);
    const checksRef = useRef(initialChecks);
    const retryAfter = useRef(0);
    useEffect(() => {
        // A server visit may include a just-submitted post. Discard any older
        // in-flight status response before applying the new owner projection.
        checkRequest.current?.abort();
        checkRequest.current = null;
        checksRef.current = initialChecks;
        setPostChecks(initialChecks);
    }, [initialChecks]);
    const refreshCheckFeed = useCallback(async () => {
        if (checkRequest.current || document.visibilityState === 'hidden' || Date.now() < retryAfter.current) return;
        const abort = new AbortController();
        checkRequest.current = abort;
        try {
            const response = await fetch(applicationUrl(`/posts/check-feed${checksRef.current.before ? `?before=${checksRef.current.before}` : ''}`), { credentials: 'same-origin', signal: abort.signal, headers: { Accept: 'application/json' } });
            if (abort.signal.aborted) return;
            if (response.status === 429) {
                const seconds = Math.max(1, Number(response.headers.get('Retry-After')) || 60);
                retryAfter.current = Date.now() + seconds * 1000;
            }
            if (!response.ok) return;
            const data = await response.json() as PostCheckFeedData;
            if (abort.signal.aborted) return;
            const completed = checksRef.current.posts.some(post => ['pending_check', 'pending_review'].includes(post.status) && !data.posts.some(next => next.id === post.id && ['pending_check', 'pending_review'].includes(next.status)));
            checksRef.current = data;
            setPostChecks(data);
            if (completed) onCompleted();
        } catch { /* Never expose unchecked content. */ }
        finally { if (checkRequest.current === abort) checkRequest.current = null; }
    }, [onCompleted]);
    useEffect(() => () => { checkRequest.current?.abort(); checkRequest.current = null; }, []);
    return { postChecks, refreshCheckFeed };
}
