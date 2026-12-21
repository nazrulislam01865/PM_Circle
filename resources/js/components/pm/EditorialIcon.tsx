import type { ReactNode } from 'react';
import { applicationUrl } from '@/lib/application-url';

export function EditorialIcon({src, size = 20, className, children}: {src?: string | null; size?: number; className?: string; children?: ReactNode}) {
    return src ? <img src={applicationUrl(src)} alt="" aria-hidden="true" width={size} height={size} className={className} decoding="async" style={{ width: size, height: size, objectFit: 'contain', display: 'inline-block', flexShrink: 0 }} /> : <>{children}</>;
}
