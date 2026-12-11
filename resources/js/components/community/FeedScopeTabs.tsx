import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { Bookmark, EyeOff, LayoutGrid, LockKeyhole, UserRound, UsersRound, type LucideIcon } from 'lucide-react';

export type FeedScope = 'all' | 'following' | 'mine' | 'saved' | 'hidden' | 'private';
export type FeedScopeCounts = { saved: number; hidden: number; private?: number };

const scopeIcons: Record<FeedScope, LucideIcon> = { all: LayoutGrid, following: UsersRound, mine: UserRound, saved: Bookmark, hidden: EyeOff, private: LockKeyhole };

const baseScopes: { value: FeedScope; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'following', label: 'Following' },
    { value: 'mine', label: 'My posts' },
];

/** Only add owner-only tabs when the member has at least one item in that list. */
export function FeedScopeTabs({ active, hrefFor, counts = { saved: 0, hidden: 0 }, showPrivate = false, only }: {
    active: FeedScope;
    hrefFor: (scope: FeedScope) => string;
    counts?: FeedScopeCounts;
    showPrivate?: boolean;
    only?: string[];
}) {
    const scopes = [
        ...baseScopes,
        ...(counts.saved > 0 ? [{ value: 'saved' as const, label: 'Saved' }] : []),
        ...(counts.hidden > 0 ? [{ value: 'hidden' as const, label: 'Hidden' }] : []),
        ...(showPrivate ? [{ value: 'private' as const, label: counts.private ? `Private (${counts.private})` : 'Private' }] : []),
    ];
    return <nav className="pm-feed-scope-tabs pm-workspace-tabs" aria-label="Filter community posts">
        {scopes.map(scope => { const Icon = scopeIcons[scope.value]; return <Link
            key={scope.value}
            href={applicationUrl(hrefFor(scope.value))}
            className={`pm-feed-scope-tab pm-workspace-tab ${active === scope.value ? 'active' : ''} ${scope.value === 'private' ? 'pm-feed-scope-private' : ''}`}
            aria-current={active === scope.value ? 'page' : undefined}
            preserveScroll
            only={only}
        ><Icon aria-hidden="true"/><span>{scope.label}</span></Link>; })}
    </nav>;
}
