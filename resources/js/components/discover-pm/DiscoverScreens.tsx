import { discoverLabel as label, useDiscoverCopy } from './DiscoverContent';
import type { ReactNode } from 'react';
import { FormField } from '@/components/pm/FormField';
import { DiscoverActions, DiscoverCard } from './DiscoverShell';
import {
    getDiscoverResults, interestAreas, profileFields, reflectionQuestions,
    type ProfileAnswers, type ProfileField,
} from '@/data/discover-pm';

export function IntroScreen({ onBegin }: { onBegin: () => void }) {
    const { intro: c } = useDiscoverCopy();
    return <DiscoverCard eyebrow={c.eyebrow} title={c.title}
        description={c.description}>
        <div className="pm-discover-info">
            <h2>{c.summaryTitle}</h2>
            <p>{c.summaryDescription}</p>
        </div>
        <p className="pm-discover-fine-print">Self-reflection is not a validated personality assessment. A short practice check gives limited evidence, not a career verdict.</p>
        <details className="pm-discover-privacy">
            <summary>{c.privacyLabel}</summary>
            <p>{c.privacyText}</p>
        </details>
        <button type="button" className="btn pm-discover-action pm-discover-begin" onClick={onBegin}>{c.start}</button>
    </DiscoverCard>;
}

export function AboutScreen({ profile, errors, onChange, onBack, onNext }: {
    profile: ProfileAnswers;
    errors: Partial<Record<ProfileField, string>>;
    onChange: (name: ProfileField, value: string) => void;
    onBack: () => void;
    onNext: () => void;
}) {
    const { navigation, about: c } = useDiscoverCopy();
    return <DiscoverCard eyebrow={c.eyebrow} title={c.title}
        description={c.description}>
        <form noValidate onSubmit={event => { event.preventDefault(); onNext(); }}>
            <div className="pm-discover-form-grid">
                {(Object.keys(profileFields) as ProfileField[]).map(field => <FormField key={field} htmlFor={`pm-discover-${field}`}
                    label={label(c,field+'Label',profileFields[field].label)}>
                    <select id={`pm-discover-${field}`} value={profile[field]} onChange={event => onChange(field, event.target.value)}
                        aria-invalid={Boolean(errors[field])} aria-describedby={errors[field] ? `pm-discover-${field}-error` : undefined}>
                        {!['education', 'age'].includes(field) && <option value="">{c.select}</option>}
                        {profileFields[field].options.map((option,i) => <option key={option} value={option}>{label(c,field+'Option'+(i+1),option)}</option>)}
                    </select>
                    {errors[field] && <p className="pm-error" id={`pm-discover-${field}-error`} role="alert">{errors[field]}</p>}
                </FormField>)}
            </div>
            <p className="pm-discover-form-note">{c.requirements}</p>
            <div className="pm-discover-actions">
                <button type="button" className="btn secondary pm-discover-action" onClick={onBack}>{navigation.back}</button>
                <button type="submit" className="btn pm-discover-action">{c.next}</button>
            </div>
        </form>
    </DiscoverCard>;
}

function Choice({ selected, label, name, value, onSelect }: { selected: boolean; label: string; name: string; value: number; onSelect: (value: number) => void }) {
    return <label className={`pm-discover-choice${selected ? ' is-selected' : ''}`}>
        <input type="radio" name={name} checked={selected} onChange={() => onSelect(value)} value={value}/>
        <span>{label}</span>
    </label>;
}

export function QuestionScreen({ index, selected, onSelect, onBack, onNext }: {
    index: number;
    selected: number | null;
    onSelect: (value: number) => void;
    onBack: () => void;
    onNext: () => void;
}) {
    const { explore: c } = useDiscoverCopy();
    const question = reflectionQuestions[index];
    const k='question'+(index+1);
    return <DiscoverCard eyebrow={`START A PM CAREER · QUESTION ${index + 1} OF ${reflectionQuestions.length} · ${label(c,k+'Eyebrow',question.eyebrow)}`}
        title={label(c,k+'Title',question.title)} description={c.description}>
        <fieldset className="pm-discover-choices"><legend className="sr-only">{c.legend}</legend>
            {question.options.map((option, choiceIndex) => <Choice key={option.label} label={label(c,k+'Option'+(choiceIndex+1),option.label)}
                selected={selected === choiceIndex} name={`pm-discover-question-${index}`} value={choiceIndex} onSelect={onSelect}/>)}
        </fieldset>
        <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={index === reflectionQuestions.length - 1 ? c.end : c.next} disabled={selected === null}/>
    </DiscoverCard>;
}

export function FindingsScreen({ answers, onBack, onNext }: {
    answers: (number | null)[];
    onBack: () => void;
    onNext: () => void;
}) {
    const { findings: c } = useDiscoverCopy();
    const { scores } = getDiscoverResults(answers);
    return <DiscoverCard eyebrow={c.eyebrow} title={c.title}
        description={c.description}>
        <div className="pm-discover-findings">
            {interestAreas.map(area => <section className="pm-discover-finding" key={area.id}>
                <div className="pm-discover-finding-heading"><h2>{label(c,area.id+'Title',area.title)}</h2><span className="pm-discover-mini-badge">{scores[area.id] > 0 ? 'Worth exploring' : 'Try to learn more'}</span></div>
                <p className="pm-discover-area-description">{label(c,area.id+'Description',area.description)}</p>
                <p className="pm-discover-try"><strong>{c.suggestion}</strong> {label(c,area.id+'Activity',area.activity)}</p>
            </section>)}
        </div>
        <p className="pm-discover-findings-note">{c.note}</p>
        <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
    </DiscoverCard>;
}

const practiceAnswers = [
    'Give every task the same priority',
    'Identify dependencies and agree owners and priorities',
    'Wait until the deadline is closer',
];

export function PracticeScreen({ selected, onSelect, onBack, onNext }: {
    selected: number | null;
    onSelect: (value: number) => void;
    onBack: () => void;
    onNext: () => void;
}) {
    const { practice: c } = useDiscoverCopy();
    return <DiscoverCard eyebrow={c.eyebrow}
        title={c.title}
        description={c.description}>
        <fieldset className="pm-discover-choices pm-discover-practice-choices"><legend className="sr-only">{c.legend}</legend>
            {practiceAnswers.map((answer, index) => <Choice key={index} label={label(c,'answer'+(index+1),answer)} name="pm-discover-practice" value={index} selected={selected === index} onSelect={onSelect}/>)}
        </fieldset>
        <div className="pm-discover-feedback" aria-live="polite">
            <h2>{c.feedbackTitle}</h2>
            <p>{c.feedbackText}</p>
            <small>One response does not measure your overall competence.</small>
        </div>
        <DiscoverActions onBack={onBack} onNext={onNext} nextLabel={c.next}/>
    </DiscoverCard>;
}

function NextSection({ title, children }: { title: string; children: ReactNode }) {
    return <section className="pm-discover-next-section"><h2>{title}</h2>{children}</section>;
}

export function NextStepScreen({ answers, onBack, onNext }: { answers: (number | null)[]; onBack: () => void; onNext: () => void }) {
    const { navigation, findings, next: c } = useDiscoverCopy();
    const { career, recommended } = getDiscoverResults(answers);
    const area = interestAreas.find(item => item.id === recommended)!;
    return <DiscoverCard eyebrow={c.eyebrow} title={c.title}
        description={c.description}>
        <div className="pm-discover-next-section pm-discover-next-overview">
            <h2>{c.overviewTitle}</h2>
            <p>{c.overviewDescription}</p>
        </div>
        <div className="pm-discover-next-highlight">
            <span className="pm-discover-next-label">{c.careerLabel}</span>
            <h2>{label(c,recommended+'Title',career.title)}</h2><p>{label(c,recommended+'Description',career.description)}</p>
        </div>
        <NextSection title={c.reasonTitle}><p>Your answers connected most often with {label(findings,area.id+'Title',area.title).toLowerCase()}. That is an interest to explore, not a verified skill or a guarantee that this role will be the right fit.</p></NextSection>
        <NextSection title={c.learningTitle}><ul>{career.skills.map((skill,i) => <li key={skill}>{label(c,recommended+'Skill'+(i+1),skill)}</li>)}</ul></NextSection>
        <NextSection title={c.activityTitle}><p>{label(c,recommended+'NextAction',career.nextAction)}</p></NextSection>
        <div className="pm-discover-actions">
            <button type="button" className="btn secondary pm-discover-action" onClick={onBack}>{navigation.back}</button>
            <button type="button" className="btn pm-discover-action" onClick={onNext}>{c.next}</button>
        </div>
    </DiscoverCard>;
}
