import { Check, BookOpen, BrainCircuit, BriefcaseBusiness, ChartNoAxesColumnIncreasing, FileText, IdCard, Link2, MessageCircle, RefreshCw, Settings, Shield, Trophy, UserRound, UsersRound, Eye, Target } from 'lucide-react';
import type { ComponentType } from 'react';
import type { PricingPlanCode } from '@/components/billing/PricingComparisonContent';

const icons = { BookOpen, BrainCircuit, BriefcaseBusiness, ChartNoAxesColumnIncreasing, FileText, IdCard, Link2, MessageCircle, RefreshCw, Settings, Shield, Trophy, UserRound, UsersRound, Eye, Target } satisfies Record<string, ComponentType<{ size?: number; strokeWidth?: number }>>;
export type ComparisonGroup = { enabled: boolean; title: string; rows: { label: string; plan_values?: Record<string,string>; description?: string; icon: string; free: string; plus: string; pro: string }[] };

// Legacy editorial rows only describe the original product tiers. Never copy a different
// tier's claims onto a new plan; custom plans show their published benefits in the header.
export function comparisonValue(row: ComparisonGroup['rows'][number], code: string): string {
    return code === 'free' || code === 'plus' || code === 'pro' ? row[code] : (row.plan_values && Object.hasOwn(row.plan_values, code) ? row.plan_values[code] : 'Not specified');
}

// Display-only values. Laravel remains authoritative for feature access.
function Cell({ value }: { value: string }) {
    return <span className={value === 'Included' ? 'pm-compare-check' : value === 'Full access' ? 'pm-compare-value pm-compare-full' : 'pm-compare-value'}>
        {value === 'Included' ? <Check size={21} strokeWidth={3} aria-label="Included"/> : value.toLowerCase() === 'not included' ? <span aria-label="Not included">—</span> : value}
    </span>;
}
export function PlanComparisonRows({ sections, codes }: { sections: ComparisonGroup[]; codes: PricingPlanCode[] }) {
    return <>
        {sections.filter(group => group.enabled && group.rows.length > 0).map((group, index) => <tbody key={index}>
            <tr className="pm-compare-group"><th colSpan={codes.length + 1} scope="rowgroup"><span className="pm-compare-group-label">{group.title}</span></th></tr>
            {group.rows.map((row, rowIndex) => { const Icon = icons[row.icon as keyof typeof icons] ?? FileText; return <tr key={rowIndex}>
                <th scope="row"><span className="pm-compare-row-label"><Icon size={18} strokeWidth={1.8} aria-hidden="true"/><span title={row.description}>{row.label}</span></span></th>
                {codes.map(code => <td key={code} className={code === 'plus' ? 'pm-compare-plus' : undefined}><Cell value={comparisonValue(row, code)}/></td>)}
            </tr>; })}
        </tbody>)}
    </>;
}
