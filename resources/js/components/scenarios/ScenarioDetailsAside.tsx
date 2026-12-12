import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { Clock, Cpu, Sliders, Target, Users } from 'lucide-react';

type ScenarioInfo = {
    difficulty: string;
    focus: string;
    minutes: number;
};

function ScenarioFactRow({ icon: Icon, label, value }: {
    icon: typeof Clock;
    label: string;
    value: string;
}) {
    return <div className="pm-scenario-detail-info-row">
        <Icon size={21} aria-hidden="true" />
        <span>{label}</span>
        <strong>{value}</strong>
    </div>;
}

/** Reusable scenario context cards; does not change member access rules. */
export type AssessmentCriterion = { description: string; max_points: number };

/** Format the saved rubric only when all three scoring labels are present.
 * Plain criteria and unexpected legacy formats remain visible verbatim. */
function CriterionDescription({ description }: { description: string }) {
    const levels = description.match(/^([\s\S]*?)\bFull\s+credit\s*:\s*([\s\S]+?)\bPartial(?:\s+credit)?\s*:\s*([\s\S]+?)\bNo\s+credit\s*:\s*([\s\S]+)$/i);
    if (!levels || !levels.slice(2).every(text => text.trim())) {
        return <p className="pm-assessment-criterion-text">{description}</p>;
    }
    const [, introduction, full, partial, none] = levels;
    return <>
        {introduction.trim() && <p className="pm-assessment-criterion-text">{introduction.trim()}</p>}
        <dl className="pm-assessment-levels">
            {[
                { label: 'Full credit', tone: 'full', text: full },
                { label: 'Partial credit', tone: 'partial', text: partial },
                { label: 'No credit', tone: 'none', text: none },
            ].map(level => <div key={level.tone} className={`pm-assessment-level is-${level.tone}`}>
                <dt>{level.label}</dt>
                <dd>{level.text.trim()}</dd>
            </div>)}
        </dl>
    </>;
}

export function ScenarioDetailsAside({ scenario, isGuest, assessmentCriteria }: { scenario: ScenarioInfo; isGuest: boolean; assessmentCriteria: AssessmentCriterion[] }) {
    return <>
        <section className="pm-sidebar-card pm-scenario-detail-aside-card" aria-labelledby="scenario-about-heading">
            <h3 id="scenario-about-heading">About this scenario</h3>
            <ScenarioFactRow icon={Sliders} label="Difficulty" value={scenario.difficulty} />
            <ScenarioFactRow icon={Target} label="Focus" value={scenario.focus} />
            <ScenarioFactRow icon={Clock} label="Practice time" value={`5–${scenario.minutes} minutes`} />
        </section>

        <section className="pm-sidebar-card pm-scenario-detail-aside-card pm-scenario-detail-ai" aria-labelledby="scenario-ai-heading">
            <h3 id="scenario-ai-heading"><Cpu size={23} aria-hidden="true" />How AI feedback works</h3>
            <p>Responses are reviewed against the assessment criteria for this scenario. Different well-reasoned approaches can earn credit.</p>
            <p className="pm-scenario-detail-ai-note">AI feedback can be imperfect. Use your judgment.</p>
            <Dialog>
                <DialogTrigger asChild><button type="button" className="pm-text-link pm-assessment-link">View assessment criteria →</button></DialogTrigger>
                <DialogContent className="pm-guide-public-shell pm-assessment-dialog">
                    <header className="pm-assessment-dialog-header">
                        <DialogTitle>Assessment criteria</DialogTitle>
                        <DialogDescription>Understand how your response will be scored. Different well-reasoned answers are welcome.</DialogDescription>
                    </header>
                    <div className="pm-assessment-dialog-body" role="region" aria-label="Assessment criteria and scoring details" tabIndex={0}>
                        {assessmentCriteria.length > 0 ? <ol className="pm-assessment-criteria-list">
                            {assessmentCriteria.map((criterion, index) => <li key={index}>
                                <div className="pm-assessment-criterion-header">
                                    <h4>Criterion {index + 1}</h4>
                                    <strong>{criterion.max_points} {criterion.max_points === 1 ? 'point' : 'points'}</strong>
                                </div>
                                <CriterionDescription description={criterion.description} />
                            </li>)}
                        </ol> : <p>Assessment criteria are not available for this scenario.</p>}
                    </div>
                    <footer className="pm-assessment-dialog-footer">
                        {assessmentCriteria.length > 0 && <div className="pm-assessment-criteria-total">
                            <span>Total available points</span>
                            <strong>{assessmentCriteria.reduce((total, criterion) => total + criterion.max_points, 0)} points</strong>
                        </div>}
                        <DialogClose asChild><button type="button" className="pm-guide-button">Close</button></DialogClose>
                    </footer>
                </DialogContent>
            </Dialog>
        </section>

        {isGuest && <section className="pm-cta-guest-card pm-scenario-detail-aside-card pm-scenario-detail-join" aria-labelledby="scenario-join-heading">
            <Users size={30} className="pm-cta-guest-icon" aria-hidden="true" />
            <h3 id="scenario-join-heading">Your perspective belongs here.</h3>
            <p>Respond, learn from feedback and track your progress.</p>
            <Link href={applicationUrl("/register")} className="pm-button pm-btn-full">Join the community — free</Link>
            <small>Member photos and full profiles are visible after sign-in.</small>
            <span className="pm-cta-guest-login">Already a member? <Link href={applicationUrl("/login")}>Log in</Link></span>
        </section>}
    </>;
}
