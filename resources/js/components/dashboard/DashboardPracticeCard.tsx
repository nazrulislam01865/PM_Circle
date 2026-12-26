import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Link } from '@inertiajs/react';
import { ArrowRight, ClipboardList, MessageCircle } from 'lucide-react';
import type { DashboardData } from '@/types/dashboard';

export function DashboardPracticeCard({ dashboard, homePrototype = false }: { dashboard: DashboardData; homePrototype?: boolean }) {
    const premium = dashboard.isDemo && dashboard.plan === 'premium' && !homePrototype;
    const scenarioUrl = dashboard.scenario ? `/dashboard/daily-challenge/${encodeURIComponent(dashboard.scenario.slug)}` : '/dashboard/daily-challenge';
    const { available } = usePageVisibility();
    if (dashboard.featureAccess?.daily === false || !available(scenarioUrl) || (premium && !available('/simulators/project'))) return null;
    return <section className={`pm-dash-card pm-dash-practice ${premium ? 'is-simulation' : ''}`} aria-label="Today's practice">
        <div className="pm-dash-practice-content"><div className="pm-dash-practice-title"><span className="pm-dash-practice-icon"><ClipboardList size={33}/></span>
            <div className="pm-dash-practice-text"><div className="pm-dash-practice-heading">{premium ? 'Continue your simulation' : "Today's practice"}</div>
                <h2>{premium ? 'ERP rollout: Stakeholder resistance' : (dashboard.scenario?.title.replace(/ What would you do\?$/, '') ?? 'A late change. A fixed deadline.')}</h2>
                <p>{premium ? 'Navigate stakeholder concerns, align communication, and choose the best strategy to keep the project on track.' : 'A real-world scenario to practise stakeholder communication, scope and risk management.'}</p>
            </div><span className="pm-dash-mini-tag">{dashboard.plan === 'free' ? 'Free sample' : 'Included in your plan'}</span>
        </div>
        {premium && <div className="pm-dash-practice-progress"><strong>4 of 7 decisions complete</strong><span><i /></span></div>}
        <div className="pm-dash-practice-actions"><Link href={applicationUrl(premium ? '/simulators/project' : scenarioUrl)} className="pm-dash-btn pm-dash-btn-primary">{premium ? 'Resume simulation' : dashboard.plan === 'free' ? 'Try free scenario' : 'Start scenario'} <ArrowRight size={22}/></Link>
            <Link href={applicationUrl(scenarioUrl)} className="pm-dash-btn pm-dash-btn-white">{premium ? <ClipboardList size={22}/> : <MessageCircle size={22}/>} {premium ? "Today's scenario" : 'Join discussion'}</Link></div>
        </div>
        <img className="pm-dash-practice-image" src={applicationUrl(premium ? '/images/dashboard/simulation-laptop.webp' : '/images/dashboard/practice-notebook.webp')} alt={premium ? 'Laptop showing an ERP simulation checklist' : 'Notebook showing the scope, time, cost and quality trade-offs'} loading="lazy"/>
    </section>;
}
