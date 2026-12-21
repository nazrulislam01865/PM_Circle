import { LegalPage } from '@/components/pm/LegalPage';
import { BrowserDataHelp, PolicyCentre } from '@/components/pm/PolicyCentre';
import { usePage } from '@inertiajs/react';
import type { LegalPageData } from '@/components/pm/LegalContent';

export default function Terms({ legalPage, policyCentre, browserData }: { legalPage: LegalPageData; policyCentre?: typeof import('@/data/policy-centre.json'); browserData?: typeof import('@/data/browser-data.json') }) {
    const { url } = usePage();
    const params = new URL(url, 'https://pmwaypoint.local').searchParams;
    if (policyCentre && params.get('view') === 'policies' && !params.has('version')) return <PolicyCentre content={policyCentre}/>;
    if (browserData && params.get('view') === 'browser-data' && !params.has('version')) return <BrowserDataHelp content={browserData}/>;
    return <LegalPage legalPage={legalPage} document="terms"/>;
}
