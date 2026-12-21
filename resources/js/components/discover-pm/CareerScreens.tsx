import { discoverLabel as label, useDiscoverCopy } from './DiscoverContent';
import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { careerTotal, completionPlan, industries, internationalRoutes, processSteps, projectRoles, salaryExamples, supportAreas,
    type IndustryId, type SalaryMarket, type SupportAreaId } from '@/data/discover-career';
import { DiscoverActions, DiscoverCard } from './DiscoverShell';

type Navigation = { onBack: () => void; onNext: () => void };

function InfoPanel({ title, children, eyebrow }: { title: string; children: ReactNode; eyebrow?: string }) {
    return <section className="pm-discover-career-info">
        {eyebrow && <p className="pm-discover-career-info-label">{eyebrow}</p>}
        <h2>{title}</h2><div>{children}</div>
    </section>;
}

function DetailRows({ items }: { items: readonly { title: string; description: string }[] }) {
    return <div className="pm-discover-detail-rows">
        {items.map(item => <section className="pm-discover-detail-row" key={item.title}>
            <h2>{item.title}</h2><p>{item.description}</p>
        </section>)}
    </div>;
}

function SelectionPills<T extends string>({ items, selected, onSelect, label }: {
    items: readonly { id: T; name: string }[];
    selected: T;
    onSelect: (id: T) => void;
    label: string;
}) {
    return <div className="pm-discover-pills" role="group" aria-label={label}>
        {items.map(item => <button key={item.id} type="button" className={`pm-discover-pill${selected === item.id ? ' is-selected' : ''}`}
            aria-pressed={selected === item.id} onClick={() => onSelect(item.id)}>{item.name}</button>)}
    </div>;
}

export function CareerScreen({ index, industry, onIndustryChange, salaryMarket, onSalaryMarketChange, salaryRole, onSalaryRoleChange, onBack, onNext }: {
    index: number;
    industry: IndustryId;
    onIndustryChange: (value: IndustryId) => void;
    salaryMarket: SalaryMarket;
    onSalaryMarketChange: (value: SalaryMarket) => void;
    salaryRole: number;
    onSalaryRoleChange: (value: number) => void;
} & Navigation) {
    const copy = useDiscoverCopy();
    const eyebrow = `${copy['career-shared'].eyebrow} · ${index + 1} OF ${careerTotal}`;
    const industryData = industries.find(item => item.id === industry) ?? industries[0];
    const pay = salaryExamples[salaryMarket];
    const selectedRole = pay.roles[salaryRole] ?? pay.roles[0];

    let content: ReactNode;
    switch (index) {
        case 0: {
            const c = copy['career-1'];
            content = <DiscoverCard eyebrow={eyebrow} title={c.title}
                description={c.description}>
                <InfoPanel title={c.panel}>
                    <p>{c.example}</p>
                </InfoPanel>
                <p className="pm-discover-career-after-panel">{c.note}</p>
                <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
            </DiscoverCard>;
            break;
        }
        case 1: {
            const c = copy['career-2'];
            content = <DiscoverCard eyebrow={eyebrow} title={c.title}>
                <DetailRows items={processSteps.map((row,i)=>({title:label(c,'step'+(i+1)+'Title',row.title),description:label(c,'step'+(i+1)+'Description',row.description)}))}/>
                <p className="pm-discover-career-caption">{c.note}</p>
                <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
            </DiscoverCard>;
            break;
        }
        case 2: {
            const c = copy['career-3'];
            content = <DiscoverCard eyebrow={eyebrow} title={c.title}>
                <DetailRows items={projectRoles.map((row,i)=>({title:label(c,'role'+(i+1)+'Title',row.title),description:label(c,'role'+(i+1)+'Description',row.description)}))}/>
                <p className="pm-discover-career-caption">{c.note}</p>
                <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
            </DiscoverCard>;
            break;
        }
        case 3: {
            const c = copy['career-4'];
            content = <DiscoverCard eyebrow={eyebrow} title={c.title}
                description={c.description}>
                <SelectionPills items={industries.map(i=>({...i,name:label(c,i.id+'Name',i.name)}))} selected={industry} onSelect={onIndustryChange} label="Choose an industry"/>
                <InfoPanel title={`Example: ${label(c,industryData.id+'Example',industryData.example)}`}><p>{label(c,industryData.id+'Detail',industryData.detail)}</p></InfoPanel>
                <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
            </DiscoverCard>;
            break;
        }
        case 4: {
            const c = copy['career-5'];
            content = <DiscoverCard eyebrow={eyebrow} title={c.title}
                description={c.description}>
                <div className="pm-discover-career-twocol">
                    <section className="pm-discover-career-outline"><h2>{c.roles}</h2><p>Project Assistant<br/>Project Coordinator<br/>PMO Analyst</p></section>
                    <section className="pm-discover-career-outline"><h2>{c.places}</h2><p>Technology &amp; services<br/>Construction &amp; engineering<br/>Development organisations</p></section>
                </div>
                <InfoPanel title={c.panel}>
                    <p>{c.tip}</p>
                </InfoPanel>
                <p className="pm-discover-career-warning">Illustrative career directions. This prototype does not show live vacancies or a measured Bangladesh demand forecast.</p>
                <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
            </DiscoverCard>;
            break;
        }
        case 5: {
            const c = copy['career-6'];
            content = <DiscoverCard eyebrow={eyebrow} title={c.title}>
                <DetailRows items={internationalRoutes.map((row,i)=>({title:label(c,'route'+(i+1)+'Title',row.title),description:label(c,'route'+(i+1)+'Description',row.description)}))}/>
                <InfoPanel title={c.panel}>
                    <p><strong>Sara · Project Coordinator</strong></p>
                    <p>“I started by organising updates and following up on actions. I learned by supporting a small delivery team.”</p>
                    <p className="pm-discover-career-caption">Fictional persona for this prototype; not a real testimonial.</p>
                </InfoPanel>
                <p className="pm-discover-career-caption">{c.note}</p>
                <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
            </DiscoverCard>;
            break;
        }
        case 6: {
            const c = copy['career-7'];
            content = <DiscoverCard eyebrow={eyebrow} title={c.title}>
                <p className="pm-discover-career-warning"><strong>DEMO VALUES ONLY — not salary research or market averages.</strong> These invented ranges demonstrate the interface. Do not use them for career or pay decisions.</p>
                <SelectionPills items={Object.entries(salaryExamples).map(([id, data]) => ({ id: id as SalaryMarket, name: data.label }))}
                    selected={salaryMarket} onSelect={onSalaryMarketChange} label="Choose a salary example market"/>
                <div className="pm-discover-career-salary-roles" role="group" aria-label="Choose an illustrative role">
                    {pay.roles.map((role, roleIndex) => <button type="button" key={role.title}
                        className={`pm-discover-career-role${salaryRole === roleIndex ? ' is-selected' : ''}`}
                        aria-pressed={salaryRole === roleIndex} onClick={() => onSalaryRoleChange(roleIndex)}>{role.label}</button>)}
                </div>
                <section className="pm-discover-career-info pm-discover-career-pay" aria-live="polite">
                    <h2>{selectedRole.title} · Illustrative range</h2>
                    <p className="pm-discover-career-pay-number">{pay.symbol}{selectedRole.range}</p>
                    <p className="pm-discover-career-caption">{pay.unit}</p>
                </section>
                <p className="pm-discover-career-pay-note">Actual pay depends on country, industry, employer, responsibility, experience and benefits. There is no guaranteed timeline for promotion.</p>
                <details className="pm-discover-career-privacy"><summary>What the live version must show</summary>
                    <p>Verified location-specific salary sources, collection dates, sample sizes, currency, employment type and limitations before pay figures are presented as market data.</p>
                </details>
                <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
            </DiscoverCard>;
            break;
        }
        case 7:
        default: {
            const c = copy['career-8'];
            content = <DiscoverCard eyebrow={eyebrow} title={c.title}
                description={c.description}>
                <InfoPanel title={c.panel}>
                    <p>{c.tip}</p>
                </InfoPanel>
                <h2 className="pm-discover-career-list-title">{c.plan}</h2>
                <div className="pm-discover-career-plan">{completionPlan.map((step,i) => <p key={i}>{label(c,'step'+(i+1),step)}</p>)}</div>
                <p className="pm-discover-career-caption">Your exploration is not a qualification or a prediction of career success.</p>
                <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
                <button className="pm-discover-print" type="button" onClick={() => window.print()}>{c.print}</button>
            </DiscoverCard>;
        }
    }
    return content;
}

export function BeginnerGoalScreen({ goal, error, onChange, onBack, onNext }: {
    goal: string;
    error: string;
    onChange: (value: string) => void;
} & Navigation) {
    const { sample: c } = useDiscoverCopy();
    return <DiscoverCard eyebrow={c.eyebrow} title={c.title}
        description={c.description}>
        <InfoPanel title={c.panel}>
            <p>{c.goalExample}</p>
        </InfoPanel>
        <p className="pm-discover-career-after-panel">{c.goalNote}</p>
        <form noValidate onSubmit={event => { event.preventDefault(); onNext(); }}>
            <label className="pm-discover-goal-label" htmlFor="pm-discover-goal">{c.label}</label>
            <textarea id="pm-discover-goal" className="pm-discover-goal-input" value={goal} maxLength={500}
                onChange={event => onChange(event.target.value)} rows={3} aria-invalid={Boolean(error)}
                aria-describedby={error ? 'pm-discover-goal-error' : 'pm-discover-goal-helper'}
                placeholder={c.placeholder}/>
            {error ? <p role="alert" className="pm-discover-goal-error" id="pm-discover-goal-error">{error}</p>
                : <p className="pm-discover-career-caption" id="pm-discover-goal-helper">Your goal stays in this browser. The next step gives a simple review checklist.</p>}
            <div className="pm-discover-actions">
                <button type="button" className="btn secondary pm-discover-action" onClick={onBack}>{c.back}</button>
                <button type="submit" className="btn pm-discover-action">{c.next}</button>
            </div>
        </form>
    </DiscoverCard>;
}

export function BeginnerReviewScreen({ goal, onBack, onNext }: { goal: string } & Navigation) {
    const { review: c } = useDiscoverCopy();
    return <DiscoverCard eyebrow={c.eyebrow} title={c.title}
        description={c.description}>
        <div className="pm-discover-career-info pm-discover-goal-result">{goal}</div>
        <h2 className="pm-discover-career-list-title">{c.checks}</h2>
        <div className="pm-discover-career-checks">
            <p><strong>{c.benefits}</strong> Name the people you want to help.</p>
            <p><strong>{c.changes}</strong> Describe a useful, observable result.</p>
            <p><strong>{c.when}</strong> Set a clear time boundary.</p>
        </div>
        <p className="pm-discover-career-caption">This is a reflection checklist, not an AI assessment of your goal.</p>
        <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
    </DiscoverCard>;
}

export function PlatformScreen({ selected, onSelect, onBack, onNext }: {
    selected: SupportAreaId;
    onSelect: (id: SupportAreaId) => void;
} & Navigation) {
    const { platform: c } = useDiscoverCopy();
    const item = supportAreas.find(area => area.id === selected) ?? supportAreas[0];
    return <DiscoverCard eyebrow={c.eyebrow} title={c.title}
        description={c.description}>
        <SelectionPills items={supportAreas.map(area => ({ id: area.id, name: label(c,area.id+'Label',area.label) }))}
            selected={selected} onSelect={onSelect} label="Explore PMwaypoint support areas"/>
        <InfoPanel title={label(c,item.id+'Title',item.title)} eyebrow={label(c,item.id+'Eyebrow',item.eyebrow)}><p>{label(c,item.id+'Description',item.description)}</p></InfoPanel>
        <section className="pm-discover-career-outline pm-discover-career-small-step" aria-live="polite">
            <h2>{c.smallStep}</h2><p>{label(c,item.id+'Step',item.step)}</p>
        </section>
        <p className="pm-discover-career-caption">Your learning and contributions can strengthen your profile. They do not guarantee a job, certification or professional connection.</p>
        <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
    </DiscoverCard>;
}

const finalChoices = [
    { title: 'Begin learning', description: 'Return to the free beginner sample.' },
    { title: 'Explore the community', description: 'Preview a practical conversation.' },
    { title: 'Join PMwaypoint — free', description: 'See how your discovery carries into onboarding.' },
] as const;

export function FinalChoiceScreen({ choice, onSelect, onBack, onBeginSample }: {
    choice: number | null;
    onSelect: (index: number) => void;
    onBack: () => void;
    onBeginSample: () => void;
}) {
    const { navigation, decision: c } = useDiscoverCopy();
    return <DiscoverCard eyebrow={c.eyebrow} title={c.title}
        description={c.description}>
        <fieldset className="pm-discover-final-choices"><legend className="sr-only">Choose your next step</legend>
            {finalChoices.map((item, index) => <label key={item.title} className={`pm-discover-final-choice${choice === index ? ' is-selected' : ''}`}>
                <input type="radio" name="pm-discover-final-choice" checked={choice === index} onChange={() => onSelect(index)}/>
                <span><strong>{label(c,'option'+(index+1)+'Label',item.title)}</strong><small>{label(c,'option'+(index+1)+'Description',item.description)}</small></span>
            </label>)}
        </fieldset>
        {choice !== null && <div className="pm-discover-final-selected" aria-live="polite">
            {choice === 0 ? <button type="button" className="btn pm-discover-action" onClick={onBeginSample}>{c.start}</button>
                : <Link className="btn pm-discover-action" href={applicationUrl(choice === 1 ? '/community' : '/register')}>
                    {choice === 1 ? c.communityLink : c.joinLink}</Link>}
        </div>}
        <div className="pm-discover-actions">
            <button type="button" className="btn secondary pm-discover-action" onClick={onBack}>{navigation.back}</button>
            <button type="button" className="pm-discover-print" onClick={() => window.print()}>{c.print}</button>
        </div>
        <p className="pm-discover-career-caption">Prototype preview: no account is created and no data is submitted.</p>
    </DiscoverCard>;
}
