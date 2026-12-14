import { Sparkle } from 'lucide-react';

/** Share one sidebar badge style across modules; retain the editorial AI label. */
export function AiBadge({ label = 'AI', variant = 'sidebar' }: { label?: string; variant?: 'sidebar' | 'editorial' }) {
    if (variant === 'editorial') return <span className="pm-insight-ai"><Sparkle size={13} aria-hidden="true"/>{label}</span>;
    return <span className="pm-member-ai-badge" aria-hidden="true"><Sparkle aria-hidden="true"/>{label}</span>;
}
