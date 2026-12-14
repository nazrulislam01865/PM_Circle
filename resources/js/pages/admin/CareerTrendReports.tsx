import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { TrendDraftWorkspace } from '@/components/admin/career-trends/TrendDraftWorkspace';

export default function CareerTrendReports(props: {automaticResearch:boolean;researchConfigured:boolean;minimum:number;coverEnabled:boolean;timezone:string;list?:'drafts'|'failed';reviewId?:number|null}) {
    return <AdminLayout title="Insights" subtitle="Generate, review and publish career reports." active="/admin/ai/insights" selectedTrendSection="reports">
        <div className="pm-dc-main"><TrendDraftWorkspace key={`${props.list ?? 'drafts'}:${props.reviewId ?? 'list'}`} {...props} initialView={props.list}/></div>
    </AdminLayout>;
}
