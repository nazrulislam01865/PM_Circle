import { usePageVisibility } from '@/components/availability/pageVisibility';
import { GrowthLayout, growthTools } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link } from '@inertiajs/react';

export default function GrowthMembership({ plan, guest = false }: { plan: { name: string; code: string; ends_at?: string | null } | null; guest?: boolean }) {
    const { available } = usePageVisibility();
    const tools = growthTools.slice(0, 4).filter(tool => available(tool.href));
    return <GrowthLayout mainClassName="wrap section">
        <Head title="Membership" />
        <div className="intro"><h1>Membership</h1><p>Grow at your own pace.</p></div>
        <div className="grid g2">
            <section className="card stack"><div className="between"><h3>{plan?.name ?? "Membership"}</h3><span className="tag green">{guest ? "Get started" : "Current plan"}</span></div>
                <h2>{plan?.name ?? "Explore membership"}</h2><p>{plan?.code === 'free' ? 'Daily challenges, community, News & Insights and your private growth workspace.' : guest ? 'Compare available plans and choose how to get started.' : 'Your active membership and usage details are available in Plan & usage.'}</p>
                <div className="row growth-home-actions"><Link className="btn" href={applicationUrl(guest ? '/register' : '/dashboard?growth=overview')}>{guest ? 'Join PMwaypoint' : 'Open My Growth'}</Link><Link className="btn outline" href={applicationUrl(guest ? '/login' : '/membership?view=usage')}>{guest ? 'Sign in' : 'Plan & usage'}</Link></div>
            </section>
            <section className="card stack"><span className="tag ink">Explore</span><h2>More ways to grow</h2>
                <p>Explore the tools available in PMwaypoint. Access depends on your membership.</p>
                {tools.map(tool => <Link key={tool.href} href={applicationUrl(tool.href)} className="violet">{tool.label}</Link>)}
                {available('/pricing') && <Link className="btn outline" href={applicationUrl('/pricing')}>Compare membership plans</Link>}
            </section>
        </div>
    </GrowthLayout>;
}
