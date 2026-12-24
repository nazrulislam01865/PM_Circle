import { usePage } from '@inertiajs/react';
import { applicationUrl } from '@/lib/application-url';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { LockKeyhole } from 'lucide-react';
import type { ReactNode } from 'react';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { DashboardShellData, MemberFeatureAccess } from '@/types/dashboard';
import { memberRouteAllowed } from './memberAccess';

export function MemberAccessLink({ href, label, children, className, access: supplied, locked: explicit, sample = false, results = false, onClick }: {
    href: string; label: string; children: ReactNode; className?: string; access?: MemberFeatureAccess; locked?: boolean; sample?: boolean; results?: boolean; onClick?: () => void;
}) {
    const Link = usePrimaryNavigationLink();
    const page = usePage<{ memberShell?: DashboardShellData | null; dashboard?: DashboardShellData }>();
    const access = page.props.memberShell?.featureAccess ?? supplied ?? page.props.dashboard?.featureAccess;
    const locked = explicit ?? !memberRouteAllowed(access, href);
    if (!locked) return <Link href={applicationUrl(href)} className={className} onClick={onClick}>{children}</Link>;
    return <Dialog><DialogTrigger asChild><button type="button" className={`${className ?? ''} pm-member-access-locked`} aria-label={`${label} — not included in your membership`} title="Not included in your membership">{children}<LockKeyhole size={14} aria-hidden="true" className="pm-member-access-lock pm-dash-nav-lock"/></button></DialogTrigger>
        <DialogContent className="pm-member-policy-dialog"><DialogHeader><DialogTitle>{label}</DialogTitle><DialogDescription>This feature is not included in your current membership. Check Plan &amp; usage for available options.</DialogDescription></DialogHeader>
            <DialogFooter>{sample && access?.examSample && <DialogClose asChild><Link href={applicationUrl('/exams/pmp/sample')} className="pm-button pm-button-outline" onClick={onClick}>Try sample</Link></DialogClose>}{results && access?.interviewResults && <DialogClose asChild><Link href={applicationUrl('/interview-preparation/results')} className="pm-button pm-button-outline" onClick={onClick}>Previous results</Link></DialogClose>}<DialogClose asChild><button type="button" className="pm-button pm-button-outline">Close</button></DialogClose><DialogClose asChild><Link href={applicationUrl('/membership?view=usage')} className="pm-button" onClick={onClick}>Plan &amp; usage</Link></DialogClose></DialogFooter></DialogContent></Dialog>;
}
