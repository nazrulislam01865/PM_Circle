import type { ReactNode } from 'react';
import { applicationUrl } from '@/lib/application-url';

/** Optional artwork for an existing decorative section icon; keep its footprint and accessible label. */
export function SectionIcon({ icon, fallback, size = 20 }: { icon?: string | null; fallback: ReactNode; size?: number }) {
    return icon ? <img className="ico" src={applicationUrl(icon)} alt="" aria-hidden="true" width={size} height={size} style={{objectFit: 'contain'}} /> : <>{fallback}</>;
}
