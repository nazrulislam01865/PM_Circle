import { Head } from '@inertiajs/react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { useAdminAccess } from '@/lib/admin-access';
import { aiManagementGroups, canSeeRequestAllowances, requestAllowanceDestination } from '@/components/admin/ai/workspace-navigation';
import { AiDestinationCards } from '@/components/admin/ai/ManagementNavigation';
import { ActionLink, Notice } from '@/components/admin/ai/WorkspaceShared';

export default function AiManagementHub({ section }: { section: string }) {
    const { can } = useAdminAccess();
    const group = aiManagementGroups.find(item => item.key === section);
    if (!group) return null; // The server restricts sections to the registered hubs.
    return <AdminLayout title={group.title} subtitle={group.description} active={group.href} breadcrumb={['PMwaypoint', 'Administration', 'AI Management', group.title]} headingAction={<ActionLink href="/admin/ai/workspace/overview">AI overview</ActionLink>}>
        <Head title={`${group.title} | PMwaypoint`}/>
        <div className="pm-ai-workspace">
            {section === 'connections' && <Notice>Open API keys and select Connect AI service. Choose your provider and the features you want to connect. The system tests and assigns the key for you. Review model prices and spending limits before testing.</Notice>}
            {section === 'assistants' && <Notice>Choose one feature at a time. Its existing settings control its availability, model and supported options. Saving one feature does not change the others.</Notice>}
            {section === 'limits' && <Notice>Provider spending limits and member AI credit allowances are separate. Set both as needed before enabling paid AI use.</Notice>}
            {section === 'advanced' && <Notice>These controls are for troubleshooting and operation-level changes. Existing configurations remain in effect until you explicitly save a change.</Notice>}
            <AiDestinationCards links={group.links.filter(link => link.href !== requestAllowanceDestination.href || canSeeRequestAllowances(can))}/>
            {section === 'connections' && <div className="pm-ai-workspace-between"><ActionLink href="/admin/ai/workspace/overview">Back to overview</ActionLink><ActionLink primary href="/admin/ai/workspace/limits">Next: Usage &amp; limits</ActionLink></div>}
            {section === 'limits' && <div className="pm-ai-workspace-between"><ActionLink href="/admin/ai/workspace/connections">Back to Connect AI</ActionLink><ActionLink primary href="/admin/ai/workspace/assistants">Next: AI features</ActionLink></div>}
        </div>
    </AdminLayout>;
}
