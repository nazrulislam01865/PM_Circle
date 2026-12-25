import { Fragment } from 'react';
import type { AcsBrief } from '@/types/ai-courses';

/** "View saved learning brief & generation inputs" panel. */
export function BriefSummary({
    brief,
}: {
    brief: AcsBrief | null | undefined;
}) {
    if (!brief) return null;
    const entries: [string, string][] = (
        [
            [
                'Lesson plan',
                brief.mode === 'ai'
                    ? 'AI-proposed · editable'
                    : 'Admin-defined',
            ],
            ['Language', brief.language],
            ['Teaching style', brief.tone],
            ['Visual direction', brief.visual],
            ['Prerequisites', brief.prerequisites],
            ['Work context', brief.context],
            ['Must cover / avoid', brief.constraints],
        ] as [string, string][]
    ).filter(([, value]) => value);
    return (
        <details className="pm-acs-editor">
            <summary>View saved learning brief &amp; generation inputs</summary>
            <dl className="pm-acs-brief-preview">
                {entries.map(([term, value]) => (
                    <Fragment key={term}>
                        <dt>{term}</dt>
                        <dd>{value}</dd>
                    </Fragment>
                ))}
            </dl>
            <h3>Course outcomes</h3>
            <ul>
                {brief.goals.map((goal, index) => (
                    <li key={index}>{goal}</li>
                ))}
            </ul>
            <h3>References · not verified</h3>
            {brief.references.length ? (
                <ul>
                    {brief.references.map((reference, index) => (
                        <li key={index}>{reference}</li>
                    ))}
                </ul>
            ) : (
                <p>None provided. Do not invent citations or statistics.</p>
            )}
            <p className="pm-acs-small">
                The AI generator drafts the course around your outcomes and work
                context. Replace generic examples and quiz items with
                course-specific material, and verify any external claims before
                approving.
            </p>
        </details>
    );
}
