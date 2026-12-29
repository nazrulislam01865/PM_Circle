import type { AcsCourseSources } from '@/types/ai-courses';
import { AcsCard, AcsState, AcsTag } from '../AcsPrimitives';

const missing: Record<string, string> = {
    none: 'The web search found no page reliable enough to use.',
    failed: 'The web search did not finish.',
    unavailable: 'The connected AI provider has no web search. It works with an OpenAI connection.',
};

/** Where the course comes from: the author's references, or the pages AI found when none were given. */
export function CourseSourcesPanel({ sources, drafted }: { sources: AcsCourseSources; drafted: boolean }) {
    const { origin, status, items } = sources;
    return (
        <AcsCard title="Sources">
            {origin === 'none' ? (
                drafted || status ? (
                    <AcsState tone="warning">
                        {status ? `${missing[status] ?? ''} ` : 'No sources were recorded for this course. '}
                        {drafted
                            ? 'The lessons come from the AI model’s general knowledge, so check the facts before you publish.'
                            : 'AI searches again when you generate the lessons.'}
                    </AcsState>
                ) : (
                    <p>You gave no references. AI will search the web for sources before it writes, and list them here.</p>
                )
            ) : (
                <>
                    <p>
                        {origin === 'ai'
                            ? 'You gave no references, so AI found these pages and wrote the course from them. Learners see them under References.'
                            : 'The references you gave. Learners see them under References.'}
                    </p>
                    <ol className="pm-acs-sources">
                        {items.map((item, index) => {
                            const href = /^https?:\/\//i.test(item.url) ? item.url : null;
                            return (
                                <li key={index}>
                                    <div>
                                        {href ? <a href={href} target="_blank" rel="noopener noreferrer">{item.title}</a> : <b>{item.title}</b>}
                                        {href && <small>{new URL(href).hostname.replace(/^www\./, '')}</small>}
                                    </div>
                                    {item.summary && <p>{item.summary}</p>}
                                    {item.lessons.length > 0 && (
                                        <AcsTag tone="ink">{`Used in lesson${item.lessons.length === 1 ? '' : 's'} ${item.lessons.join(', ')}`}</AcsTag>
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                    {origin === 'ai' && <p className="pm-acs-small">Open the sources and check the facts before you approve the course.</p>}
                </>
            )}
        </AcsCard>
    );
}
