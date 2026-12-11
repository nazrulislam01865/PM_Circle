import { usePage as useInertiaPage } from '@inertiajs/react';
import { useMemo } from 'react';
import { canonicalPath } from '@/lib/application-url';

/** UI route matching continues to use logical paths; Inertia itself keeps the real browser URL. */
export const useApplicationPage: typeof useInertiaPage = (() => {
    const page = useInertiaPage();
    return useMemo(() => ({ ...page, url: canonicalPath(page.url) }), [page]);
}) as typeof useInertiaPage;
