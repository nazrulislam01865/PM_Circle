import type { ReactNode } from 'react';
import type { AcsQa, AcsRollup } from '@/types/ai-courses';
import { AcsState } from './AcsPrimitives';

/** Prototype `.adm-metric`: label, value and an optional hint. */
export function AcsMetric({
    label,
    value,
    hint,
}: {
    label: string;
    value: ReactNode;
    hint?: string;
}) {
    return (
        <div className="pm-acs-metric">
            <span>{label}</span>
            <b>{value}</b>
            {hint && <small>{hint}</small>}
        </div>
    );
}

export function AcsMetrics({ children }: { children: ReactNode }) {
    return <div className="pm-acs-metrics">{children}</div>;
}

/** Prototype `.csg-funnel-row`: "{label} {n}" with a full-width progress bar. */
export function AcsFunnelRow({
    label,
    value,
    max,
}: {
    label: string;
    value: number;
    max: number;
}) {
    return (
        <div className="pm-acs-funnel-row">
            <label>
                {label} <b>{value}</b>
                <progress max={Math.max(1, max)} value={value} />
            </label>
        </div>
    );
}

/** Prototype `.adm-table`: a scrolling table whose first cell in each row is a row heading. */
export function AcsTable({
    head,
    rows,
}: {
    head: string[];
    rows: ReactNode[][];
}) {
    return (
        <div className="pm-acs-table">
            <table>
                <thead>
                    <tr>
                        {head.map((cell) => (
                            <th key={cell}>{cell}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, index) => (
                        <tr key={index}>
                            {row.map((cell, j) =>
                                j === 0 ? (
                                    <th key={j}>{cell}</th>
                                ) : (
                                    <td key={j}>{cell}</td>
                                ),
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/** Course roll-up line: viewed · enrolled · progressing · completed · rating. */
export function AcsRollupLine({ rollup }: { rollup: AcsRollup | null }) {
    if (!rollup) return null;
    return (
        <p className="pm-acs-small pm-acs-rollup">
            <span>{rollup.viewed} viewed</span>
            <span>{rollup.enrolled} enrolled</span>
            <span>{rollup.progressing} progressing</span>
            <span>{rollup.completed} completed</span>
            <span>
                {rollup.ratingCount && rollup.ratingAverage !== null
                    ? `${rollup.ratingAverage.toFixed(1)} ★ (${rollup.ratingCount})`
                    : 'No ratings'}
            </span>
        </p>
    );
}

/** Structure check result: passed, failed (error styling), stale, or never run. */
export function AcsIssues({ qa }: { qa: AcsQa | null }) {
    if (!qa) return <p>No check run for this draft.</p>;
    if (!qa.current)
        return (
            <AcsState tone="warning">
                Course content changed. Run the checks again.
            </AcsState>
        );
    if (qa.passing)
        return (
            <AcsState tone="success">Passed. Ready for human review.</AcsState>
        );
    return (
        <div className="pm-acs-state pm-acs-state--error" role="alert">
            <ul className="pm-acs-issues">
                {qa.issues.map((issue, index) => (
                    <li key={index}>
                        <b>{issue.name}</b>: {issue.missing.join(', ')}
                    </li>
                ))}
            </ul>
        </div>
    );
}
