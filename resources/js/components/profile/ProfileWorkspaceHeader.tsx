import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { useLayoutEffect, useRef } from 'react';
import { Link, usePage } from '@inertiajs/react';
import { Eye, Pencil, LayoutGrid, FileText, Sparkles, Shield, type LucideIcon } from 'lucide-react';

export type ProfileTab = 'overview' | 'edit' | 'imports' | 'privacy' | 'assistant';
const descriptions: Record<ProfileTab, string> = {
    overview: 'Manage your professional profile and build your résumé.',
    edit: 'Manage your professional profile and build your résumé.',
    imports: 'Manage your information, skills and preferences to get the most out of PMwaypoint.',
    privacy: 'Manage your professional profile and who can see it.',
    assistant: 'Manage your professional profile and build your résumé.',
};
const tabs: { id: ProfileTab; label: string; icon: LucideIcon }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid }, { id: 'edit', label: 'Edit profile', icon: Pencil },
    { id: 'imports', label: 'Resume & imports', icon: FileText }, { id: 'assistant', label: 'Resume Builder', icon: Sparkles },
    { id: 'privacy', label: 'Privacy', icon: Shield },
];
export function ProfileWorkspaceHeader({ tab, memberId, canUseAssistant, onTab }: { tab: ProfileTab; memberId: number; canUseAssistant: boolean; onTab: (tab: ProfileTab) => void }) {
    const { profileResumeImportsVisible } = usePage<{ profileResumeImportsVisible?: boolean }>().props;
    const { available } = usePageVisibility();
    const isEditor = tab === 'edit' || tab === 'assistant';
    const tabsRef = useRef<HTMLElement>(null);
    useLayoutEffect(() => {
        const nav = tabsRef.current;
        const workspace = nav?.closest<HTMLElement>('.pm-profile-page--overview');
        if (tab !== 'overview' || !nav || !workspace) return;
        const measure = () => workspace.style.setProperty('--pm-profile-overview-nav-height', `${nav.getBoundingClientRect().height}px`);
        measure();
        const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
        observer?.observe(nav);
        return () => { observer?.disconnect(); workspace.style.removeProperty('--pm-profile-overview-nav-height'); };
    }, [tab]);
    return <>
        <header className="pm-profile-top-bar pm-profile-workspace-header">
            <div className="pm-profile-top-titles"><h1>My profile</h1><p>{descriptions[tab]}</p></div>
            <div className="pm-profile-top-actions">
                {tab === 'overview' && available(`/members/${memberId}`) && <Link href={applicationUrl(`/members/${memberId}`)} className="pm-btn pm-btn-secondary" title="Preview your public profile"><Eye size={17}/> Preview public profile</Link>}
                {(tab === 'overview' || tab === 'assistant') && <button type="button" className="pm-btn pm-btn-primary" onClick={()=>onTab('edit')}><Pencil size={17}/> Edit profile</button>}
            </div>
        </header>
        <nav ref={tabsRef} className={isEditor ? 'pm-profile-nav-tabs pm-workspace-tabs' : 'pm-profile-nav-tabs pm-member-tertiary-sticky pm-workspace-tabs'} aria-label="Profile tabs">
            {tabs.filter(item => (item.id !== 'assistant' || (canUseAssistant && available('/settings/profile?tab=assistant'))) && (item.id !== 'imports' || (profileResumeImportsVisible === true && available('/settings/profile?tab=imports')))).map(item=><button key={item.id} type="button" onClick={()=>onTab(item.id)} className={`pm-profile-tab-item pm-workspace-tab ${tab===item.id?'is-active':''}`} aria-current={tab===item.id?'page':undefined} aria-description={item.id==='assistant'?'AI-assisted':undefined}><item.icon aria-hidden="true"/><span>{item.label}</span></button>)}
        </nav>
    </>;
}
