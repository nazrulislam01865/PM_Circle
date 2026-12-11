import { applicationUrl } from '@/lib/application-url';
import { Link, usePage } from '@inertiajs/react';
import { Settings, LockKeyhole, Monitor } from 'lucide-react';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import type { DashboardShellData } from '@/types/dashboard';
import type { ReactNode } from 'react';

/** Section heading for the standalone account settings cards. */
export function MemberSettingsHeading({ title, description }: { title: string; description: string }) {
    return <header className="pm-member-settings-section-heading">
        <h2>{title}</h2>
        <p>{description}</p>
    </header>;
}

/** All authenticated settings pages use the same PMwaypoint navigation shell. */
export function MemberSettingsPage({ active, children }: { active: 'security' | 'appearance'; children: ReactNode }) {
    const { memberShell } = usePage<{ memberShell?: DashboardShellData }>().props;
    const shell: DashboardShellData = memberShell ?? {
        plan: 'free', member: { id: 0, name: 'Member', role: '', completion: 0 }, isDemo: false,
    };
    return <MemberDashboardLayout dashboard={shell}>
        <div className="pm-member-settings">
            <header className="pm-member-settings-heading">
                <h1>Account settings</h1><p>Manage your account and preferences.</p>
            </header>
            <nav className="pm-member-settings-tabs pm-workspace-tabs" aria-label="Account settings">
                <Link href={applicationUrl("/settings/account")} className="pm-workspace-tab"><Settings aria-hidden="true"/><span>All settings</span></Link>
                <Link href={applicationUrl("/settings/security")} className={`pm-workspace-tab${active === 'security' ? ' is-active' : ''}`} aria-current={active === 'security' ? 'page' : undefined}><LockKeyhole aria-hidden="true"/><span>Security</span></Link>
                <Link href={applicationUrl("/settings/appearance")} className={`pm-workspace-tab${active === 'appearance' ? ' is-active' : ''}`} aria-current={active === 'appearance' ? 'page' : undefined}><Monitor aria-hidden="true"/><span>Appearance</span></Link>
            </nav>
            <div className="pm-member-settings-panels">{children}</div>
        </div>
    </MemberDashboardLayout>;
}
