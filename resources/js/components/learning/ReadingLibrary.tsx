import { useRef, useState } from 'react';
import { CourseLink } from './CoursePrototype';
import { lessonRequest } from './lessonRequest';
import { courseLessonHref, demoCourseHref } from '@/types/learning';

type LibraryItem = {
    id: number;
    source: 'annotation' | 'lesson' | 'cue';
    course: string;
    slug: string;
    lesson: string;
    position: number | null;
    kind: 'cue' | 'highlight' | 'discussion' | 'note';
    quote: string | null;
    body: string | null;
    earlierHref?: string | null;
    isEarlier?: boolean;
    lessonKey: string | null;
    cardKey: string | null;
};
export type ReadingLibraryData = { items: LibraryItem[]; page: number; more: boolean };
const itemKey = (item: LibraryItem) => `${item.source}-${item.id}`;

export function ReadingLibrary({ data, root }: { data?: ReadingLibraryData | null; root: string }) {
    const [busy, setBusy] = useState<string | null>(null);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const [removed, setRemoved] = useState<Set<string>>(() => new Set());
    const lock = useRef(false);
    const heading = useRef<HTMLHeadingElement>(null);
    const items = (data?.items ?? []).filter(item => !removed.has(itemKey(item)));
    const cues = items.filter(item => item.kind === 'cue');
    const annotations = items.filter(item => item.kind !== 'cue');

    const remove = async (item: LibraryItem) => {
        if (lock.current || item.position === null || !item.lessonKey || (item.source === 'cue' && !item.cardKey)) return;
        lock.current = true;
        setBusy(itemKey(item));
        setError('');
        setNotice('');
        const path = demoCourseHref(item.slug) + '/lessons/' + item.position;
        try {
            if (item.source === 'cue') {
                await lessonRequest(`${path}/interact`, { lessonKey: item.lessonKey, action: 'cue', card: item.cardKey, result: 'remove' });
            } else if (item.source === 'lesson') {
                await lessonRequest(`${path}/notes`, { lessonKey: item.lessonKey, notes: null });
            } else {
                await lessonRequest(`${path}/interact`, { lessonKey: item.lessonKey, action: 'remove-note', id: item.id });
            }
            setNotice(item.kind === 'cue' ? 'Cue card removed.' : 'Reading item removed.');
            setRemoved(items => new Set([...items, itemKey(item)]));
            heading.current?.focus({ preventScroll: true });
        } catch (err) {
            setError(err instanceof TypeError ? 'Connection unavailable. Please try again.' : err instanceof Error ? err.message : 'Unable to remove this item.');
        } finally {
            lock.current = false;
            setBusy(null);
        }
    };
    const controls = (item: LibraryItem) => {
        if (item.position === null) return item.earlierHref ? <div className="rb-actions"><CourseLink to={item.earlierHref} kind="btn outline">Read with the earlier text</CourseLink></div> : null;
        const passage = item.source === 'annotation' && item.kind !== 'discussion';
        const target = item.kind === 'cue' ? '#lesson-cues' : passage ? '#reading-note-' + item.id : '#notes';
        return <div className={item.kind === 'cue' ? 'co-library-cue-actions' : 'rb-actions'}>
            <CourseLink to={courseLessonHref(root, item.slug, item.position) + target} kind={item.kind === 'cue' ? 'link' : 'btn outline'}>{item.kind === 'cue' ? 'Open lesson cue card' : passage ? 'Open exact passage' : 'Open lesson notes'}</CourseLink>
            {item.lessonKey && (item.source !== 'cue' || item.cardKey) && <>{item.kind === 'cue' && <span aria-hidden="true"> · </span>}<button type="button" className="btn outline" disabled={busy !== null} aria-label={`Remove ${item.kind === 'cue' ? 'cue card' : 'reading item'} from ${item.lesson}`} onClick={() => void remove(item)}>{busy === itemKey(item) ? 'Removing…' : 'Remove'}</button></>}
        </div>;
    };
    return <>
        <p className="sr-only" role="status">{notice}</p>
        {error && <p className="notice" role="alert">{error}</p>}
        {cues.length > 0 && <section className="co-panel card co-library-cues"><h2>Saved cue cards</h2>
            {cues.map(item => <article className="co-annotation" key={itemKey(item)}><details><summary>{item.quote}</summary><p>{item.body}</p></details>{controls(item)}</article>)}
        </section>}
        <section className="co-panel card"><h2 ref={heading} tabIndex={-1}>Your reading library</h2>
            {annotations.length ? <div className="co-annotations">{annotations.map(item => <article className="co-annotation" key={itemKey(item)}>
                <span className={'tag ' + (item.kind === 'highlight' ? 'green' : 'ink')}>{item.kind === 'highlight' ? 'Highlight' : item.kind === 'discussion' ? 'Saved discussion' : 'Private note'}</span>
                <small>{item.course} · {item.lesson}</small>{item.isEarlier && <small> · Earlier version of this lesson</small>}
                {item.quote && <blockquote>{item.quote}</blockquote>}
                {item.body && <p>{item.body}</p>}
                {controls(item)}
            </article>)}</div> : <><p>Highlight a few words as you read or leave yourself a note. Saved passages show here with a link back to the exact section.</p><CourseLink to={root} kind="btn">Find a course</CourseLink></>}
            <nav className="rb-actions" aria-label="Reading library pages">
                {data && data.page > 1 && <CourseLink to={root + '/my-learning?view=notes&page=' + (data.page - 1)}>Previous</CourseLink>}
                {data?.more && <CourseLink to={root + '/my-learning?view=notes&page=' + (data.page + 1)}>Next</CourseLink>}
            </nav>
        </section>
    </>;
}
