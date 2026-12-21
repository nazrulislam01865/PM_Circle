import { applicationUrl } from '@/lib/application-url';
import type { LucideIcon } from 'lucide-react';
import { useState } from 'react';

/** Editor-uploaded decorative raster; unchanged icon and sizing when no override is set. */
export function HomeSlotIcon({ image, fallback: Icon, size, className }: {
    image?: string | null; fallback: LucideIcon; size?: number; className?: string;
}) {
    const [failed, setFailed] = useState('');
    return image && image !== failed
        ? <img src={applicationUrl(image)} alt="" aria-hidden="true" className={className} width={size || 24} height={size || 24}
            style={{ width: size || 24, height: size || 24, objectFit: 'contain', flexShrink: 0 }} onError={() => setFailed(image)}/>
        : <Icon aria-hidden="true" size={size} className={className}/>;
}
