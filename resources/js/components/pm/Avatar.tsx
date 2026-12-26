import { applicationUrl } from '@/lib/application-url';
import { useState } from 'react';

/** Demo portraits are extracted from the supplied UI reference. Real members get initials until upload. */
const swatches = ['var(--pm-tone-d7e4f6)', 'var(--pm-tone-d7e8e5)', 'var(--pm-tone-f2e1df)', 'var(--pm-tone-e6e1f2)', 'var(--pm-tone-f4e6cd)'];
const portraitByName: Record<string, string> = {
    'Community Hero': 'community-hero',
    'Community Top': 'community-top',
    'Community Right': 'community-right',
    'Community Bottom': 'community-bottom',
    'Community Lower Right': 'community-lower-right',
    'Nadia Rahman': 'nadia', 'Arif Hasan': 'arif', 'Sarah Chen': 'sarah-chen',
    'Omar Farooq': 'omar', 'Priya Nair': 'priya', 'Marcus Lee': 'marcus',
    'Alex Rivera': 'alex', 'Fatima Khan': 'fatima', 'Sara Ahmed': 'sara',
    'Daniel Chen': 'daniel', 'Meera Das': 'meera',
};
/** `eager` is for always-visible chrome such as the header: a lazy image there paints blank for a frame each time the shell remounts. */
export function Avatar({ name, size = 42, src, disableDemoFallback = false, eager = false }: { name: string; size?: number; src?: string | null; disableDemoFallback?: boolean; eager?: boolean }) {
    const index = Array.from(name).reduce((value, char) => value + char.charCodeAt(0), 0) % swatches.length;
    const initials = name.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase();
    const portrait = src || (!disableDemoFallback && portraitByName[name] ? `/images/demo/${portraitByName[name]}.webp` : null);
    const [failed, setFailed] = useState<string | null>(null);
    const uploaded = portrait?.match(/^\/storage\/profile-avatars\/([a-zA-Z0-9._-]+)$/);
    const mediaUrl = uploaded ? `/profile-media/avatar/${encodeURIComponent(uploaded[1])}` : portrait;
    const displayed = failed === mediaUrl ? null : mediaUrl;
    return <span aria-label={name} title={name} className="pm-avatar" style={{ width: size, height: size, background: swatches[index], fontSize: `max(var(--pm-avatar-initial-min), ${size * 0.28}px)` }}>
        {displayed ? <img src={applicationUrl(displayed)} onError={() => setFailed(displayed)} alt="" loading={eager ? 'eager' : 'lazy'} style={{ width: '100%', height: '100%', objectFit: 'cover' }}/> : initials}
    </span>;
}
