import type { ReactNode } from 'react';

/** Shared compact workspace header; each role supplies its own authorized actions. */
export function CompactWorkspaceHeader({ actions, leading, center, className = '', label }: {
    actions: ReactNode; leading?: ReactNode; center?: ReactNode; className?: string; label: string;
}) {
    return <header className={`pm-member-compact-header${className ? ` ${className}` : ''}`} aria-label={label}>
        <div className="pm-member-compact-header-inner">
            {leading}
            {center}
            <div className="pm-member-compact-actions">{actions}</div>
        </div>
    </header>;
}

