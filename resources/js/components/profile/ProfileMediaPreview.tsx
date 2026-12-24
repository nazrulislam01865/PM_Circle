import { useState, type ReactNode } from 'react';
import { applicationUrl } from '@/lib/application-url';

export function ProfileMediaPreview({ src, fallback, className }: {
    src?: string | null; fallback: ReactNode; className?: string;
}) {
    const [failedSource, setFailedSource] = useState<string | null>(null);
    return src && src !== failedSource
        ? <img className={className} src={applicationUrl(src)} alt="" onError={() => setFailedSource(src)}/>
        : <>{fallback}</>;
}
