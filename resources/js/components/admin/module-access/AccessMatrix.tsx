import type { CSSProperties } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Link } from '@inertiajs/react';
import { applicationUrl } from '@/lib/application-url';
import { Label } from '@/components/ui/label';


export const plans = ['Free', 'Plus', 'Pro'] as const;
export type Value = boolean | number | number[] | '';
export type Matrix = Record<string, Value[]>;
export type Feature = { key: string; group: string; name: string; detail: string; kind: 'boolean' | 'options' | 'number'; options: string[] };
const freeOnlyReleaseFlags = new Set(['release_resume_ai', 'release_interview_ai', 'release_course_starting_point']);
export const describe = (feature: Feature, value: Value, index: number) => freeOnlyReleaseFlags.has(feature.key) && index > 0 ? 'Existing plan permissions apply' : feature.kind === 'number'
    ? `${Number(value).toLocaleString('en-US')} ${index === 0 ? 'once' : '/ month'}`
    : Array.isArray(value) ? value.map(i => feature.options[i]).join(' + ') || 'Not Included' : value ? feature.options[0] : 'Not Included';

function AccessCell({ feature, value, index, planName, change, disabled }: { planName: string; feature: Feature; value: Value; index: number; change: (v: Value) => void; disabled: boolean }) {
    const label = `${feature.name}: ${planName}`;
    if (freeOnlyReleaseFlags.has(feature.key) && index > 0) {
        return <small>Existing plan permissions apply</small>;
    }
    if (feature.kind === 'number') {
        return <div className="pm-module-token-field">
            <strong>{Number(value).toLocaleString('en-US')}</strong>
            <small>{index === 0 ? 'One-time starter credits' : 'Monthly credits'}</small>
        </div>;
    }
    return <div className="pm-module-checks">{feature.options.map((option, i) => {
        const id = `module-access-${feature.key}-${index}-${i}`;
        const checked = Array.isArray(value) ? value.includes(i) : value === true;
        return <div className="pm-module-check" key={option}>
            <Checkbox id={id} type="button" aria-label={`${label}: ${option}`} disabled={disabled} checked={checked} onCheckedChange={next => {
                const enabled = next === true;
                if (!Array.isArray(value)) return change(enabled);
                change(enabled ? [...new Set([...value, i])].sort((a,b) => a-b) : value.filter(v => v !== i));
            }}/>
            <Label htmlFor={id}>{option}</Label>
        </div>;
    })}</div>;
}

export function AccessMatrix({ features, matrix, change, disabled, planNames = [...plans] }: { planNames?: string[]; features: Feature[]; matrix: Matrix; change: (key: string, i: number, v: Value) => void; disabled: boolean }) {
    const groups = [...new Set(features.map(f => f.group))];
    return <div className="pm-module-table-wrap"><table className="pm-module-table" data-many-plans={planNames.length > 3 || undefined} style={planNames.length > 3 ? {'--matrix-min-width': `${18+planNames.length*10}rem`} as CSSProperties : undefined}><thead><tr><th scope="col">Module / feature</th>{planNames.map((_,i) => <th scope="col" key={i}>{planNames[i]}</th>)}</tr></thead>{groups.map(group => <tbody key={group}><tr className="pm-module-group"><th colSpan={planNames.length+1} scope="rowgroup">{group}</th></tr>{features.filter(f => f.group === group).map(f => <tr key={f.key}><th scope="row"><strong>{f.name}</strong><small>{f.kind === 'number' ? <Link href={applicationUrl('/admin/ai/usage-management?tab=plans')}>Manage in AI configuration</Link> : f.detail}</small></th>{planNames.map((_,i) => <td key={i} data-plan={planNames[i]}><AccessCell planName={planNames[i]} feature={f} value={matrix[f.key][i]} index={i} disabled={disabled} change={v => change(f.key,i,v)}/></td>)}</tr>)}</tbody>)}{!features.length && <tbody><tr><td colSpan={planNames.length+1}>No matching features.</td></tr></tbody>}</table></div>;
}
