import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { AdminTabLabel } from '@/components/admin/AdminTabLabel';

export const pmpBankUrl = '/admin/exam-simulator/pmp/questions';

export function PmpManagementTabs({active}: {active: 'bank' | 'settings' | 'ai'}) {
    const tabs = [
        {key:'bank', href:pmpBankUrl, label:'Question bank and import', icon:'bank'},
        {key:'settings', href:`${pmpBankUrl}?tab=settings`, label:'Exam settings', icon:'settings'},
        {key:'ai', href:'/admin/ai/pmp-settings', label:'AI settings', icon:'ai'},
    ];
    return <nav className="pm-dc-tabs pm-pmp-management-tabs" aria-label="PMP administration">
        {tabs.map(tab => <Link key={tab.key} href={applicationUrl(tab.href)} className={active === tab.key ? 'is-active' : ''} aria-current={active === tab.key ? 'page' : undefined}><AdminTabLabel icon={tab.icon}>{tab.label}</AdminTabLabel></Link>)}
    </nav>;
}
