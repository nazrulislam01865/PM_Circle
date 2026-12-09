import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { TrendDraftWorkspace } from '@/components/admin/career-trends/TrendDraftWorkspace';

export default function CareerTrendReports(props: {automaticResearch:boolean;researchConfigured:boolean;minimum:number;coverEnabled:boolean;timezone:string;list?:'drafts'|'failed'}) {
    return <AdminLayout title="Career Trends" subtitle="Generate, review and publish career reports." active="/admin/ai/career-trends" selectedTrendSection="reports">
        <div className="pm-dc-main"><TrendDraftWorkspace key={props.list ?? 'drafts'} {...props} initialView={props.list}/></div>
    </AdminLayout>;
}
