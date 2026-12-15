import { CheckCircle2 } from 'lucide-react';
import { resumeBuilderGroups, type BuilderGroupId } from './resumeBuilderGroups';

export function ResumeBuilderStepper({ active, completed, started, disabled, onChange }: {
    active: BuilderGroupId; completed: readonly BuilderGroupId[]; started: readonly BuilderGroupId[]; disabled: boolean; onChange: (id: BuilderGroupId) => void;
}) {
    const step = resumeBuilderGroups.findIndex(group => group.id === active) + 1;
    return <nav className="pm-resume-builder-stepper" aria-label="Resume Builder steps">
        <div className="pm-resume-builder-stepper-segments">
            {resumeBuilderGroups.map((group, index) => {
                const done = completed.includes(group.id);
                const state = done ? 'Complete' : active === group.id ? 'In progress' : started.includes(group.id) ? 'Incomplete' : 'Not started';
                return <button key={group.id} type="button" className={`pm-resume-builder-step${active === group.id ? ' is-active' : ''}${done ? ' is-complete' : ''}`} disabled={disabled} aria-label={`Step ${index + 1}: ${group.label} — ${state}`} aria-current={active === group.id ? 'step' : undefined} onClick={() => onChange(group.id)}>
                    <span className="pm-resume-step-label"><span className="pm-resume-step-number" aria-hidden="true">{done ? <CheckCircle2 aria-hidden="true"/> : `${index + 1}.`}</span>{' '}<span>{group.label}</span></span><span className="pm-resume-step-state"><small>{state}</small></span>
                </button>;
            })}
        </div>
        <div className="pm-resume-builder-stepper-status"><span>Step {step} of {resumeBuilderGroups.length}</span><span>{completed.length} of {resumeBuilderGroups.length} complete</span></div>
    </nav>;
}
