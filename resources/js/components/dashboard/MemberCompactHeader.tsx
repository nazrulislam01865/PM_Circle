import { CompactWorkspaceHeader } from '@/components/pm/CompactWorkspaceHeader';
import { usePage } from '@inertiajs/react';
import { MemberHeaderSlider } from '@/components/dashboard/MemberHeaderSlider';
import { ChevronRight, Menu } from 'lucide-react';
import { Brand } from '@/components/pm/Brand';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import type { DashboardShellData } from '@/types/dashboard';

/** Authenticated-only header. Navigation belongs in the shared sidebar. */
export function MemberCompactHeader({ dashboard, onOpenNavigation, onExpandNavigation, navigationOpen = false, unifiedSearch = false, showSlider = true }: {
    dashboard: DashboardShellData;
    onOpenNavigation?: (button: HTMLButtonElement) => void;
    navigationOpen?: boolean;
    unifiedSearch?: boolean;
    onExpandNavigation?: () => void;
    /** Keep the timed examination workspace free from rotating distractions. */
    showSlider?: boolean;
}) {
    const { memberShell } = usePage<{ memberShell?: DashboardShellData | null }>().props;
    const member = memberShell?.member ?? dashboard.member;
    const firstName = member.name?.trim().split(/\s+/)[0];
    const navigation = <>
            {onOpenNavigation && <button type="button" className="pm-member-sidebar-trigger" aria-label="Open member navigation" aria-controls="pm-member-sidebar" aria-expanded={navigationOpen} onClick={event => onOpenNavigation(event.currentTarget)}><Menu size={23} aria-hidden="true"/></button>}
            {onExpandNavigation && <button type="button" className="pm-member-sidebar-expand" aria-label="Expand navigation" aria-controls="pm-member-sidebar" aria-expanded={false} onClick={onExpandNavigation}><ChevronRight size={20} aria-hidden="true"/></button>}
            <div className="pm-member-compact-brand"><Brand href="/dashboard"/></div>
        </>;
    return <CompactWorkspaceHeader label="Member header" className={showSlider ? 'pm-member-header-with-slider' : ''}
        leading={showSlider ? <div className="pm-member-header-leading">{navigation}<span className="pm-member-header-welcome">{firstName ? `Welcome back, ${firstName}` : 'Welcome back'}</span></div> : navigation}
        center={showSlider ? <MemberHeaderSlider completion={member.completion} access={memberShell?.featureAccess ?? dashboard.featureAccess}/> : undefined} actions={<DashboardHeader name={dashboard.member.name} avatar={dashboard.member.avatar_path} isDemo={dashboard.isDemo} unifiedSearch={unifiedSearch} compact/>}/>;
}
