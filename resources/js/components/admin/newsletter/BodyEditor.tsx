import {
    ArrowDown,
    ArrowUp,
    BarChart3,
    Hash,
    Image as ImageIcon,
    Info,
    ListChecks,
    Network,
    Pencil,
    PieChart,
    Plus,
    Table2,
    Trash2,
    TrendingUp,
    Type,
    Workflow,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import '../../../../css/pm-article-flow.css';
import { api } from './api';
import { PictureCard } from './PictureCard';
import type { Issue } from './types';
import { VisualForm } from './VisualForm';
import {
    blankVisual,
    joinBody,
    moveVisual,
    readVisual,
    splitAt,
    splitBody,
    visualNames,
    visualProblem,
    withUnits,
    writeVisual,
    type Part,
    type Visual,
    type VisualKind,
} from './visualBlocks';

type Piece = Part & { id: number };
type Editing = { id: number; visual: Visual; before: string; fresh: boolean };

const menu: [VisualKind, LucideIcon, string][] = [
    ['picture', ImageIcon, 'A scene, made to match the cover'],
    ['table', Table2, 'Compare things point by point'],
    ['bar', BarChart3, 'Compare amounts'],
    ['line', TrendingUp, 'Show change over time'],
    ['pie', PieChart, 'Show shares of a whole'],
    ['stat', Hash, 'Bring out one number'],
    ['flow', Workflow, 'Steps in order'],
    ['checklist', ListChecks, 'Things to do'],
    ['map', Network, 'What connects to what'],
    ['note', Info, 'A note, tip or warning'],
];
const icons = new Map(menu.map(([kind, Icon]) => [kind, Icon]));

// Parts read from the article are numbered by place, so the server and the browser agree. Added parts count on from here.
let count = 1000;
const piece = (part: Part): Piece => ({ ...part, id: ++count });
const textPiece = (text: string) => piece({ kind: 'text', text });
const read = (body: string) => {
    const parts = splitBody(body);
    return (parts.length ? parts : [{ kind: 'text' as const, text: '' }]).map((part, index): Piece => ({ ...part, id: index + 1 }));
};

/** The article text with every visual shown where readers see it, each with its own edit, move and delete buttons. */
export function BodyEditor({
    issue,
    value,
    editable,
    labelledBy,
    describedBy,
    busy,
    coverBusy,
    onChange,
    onMake,
}: {
    issue: Issue;
    value: string;
    editable: boolean;
    labelledBy: string;
    describedBy?: string;
    busy: boolean;
    coverBusy: boolean;
    onChange: (body: string) => void;
    /** Ask for a picture, then save the text that names it. Resolves to its number, or null when it was refused. */
    onMake: (
        description: string,
        from: number | null,
        change: string | null,
        place: (id: number) => string,
    ) => Promise<number | null>;
}) {
    const [pieces, setPieces] = useState(() => read(value));
    const [editing, setEditing] = useState<Editing | null>(null);
    const [adding, setAdding] = useState(false);
    const [removed, setRemoved] = useState<{ piece: Piece; index: number } | null>(null);
    const [matching, setMatching] = useState(false);
    const caret = useRef<{ id: number; at: number } | null>(null);
    const sent = useRef(value);
    const root = useRef<HTMLDivElement>(null);

    // A saved or reloaded article replaces the parts; the editor's own changes do not.
    useEffect(() => {
        if (value.trim() === sent.current.trim()) return;
        sent.current = value;
        setPieces(read(value));
        setEditing(null);
        setRemoved(null);
    }, [value]);

    const commit = (next: Piece[]) => {
        setPieces(next);
        const body = joinBody(next);
        sent.current = body;
        onChange(body);
        return body;
    };
    const replace = (id: number, text: string, list = pieces) =>
        list.map((item) => (item.id === id ? { ...item, ...(splitBody(text)[0] ?? { text }), text } : item));

    const visuals = pieces.filter((item) => item.kind !== 'text' && item.text);
    const previews = usePreviews(
        issue,
        visuals.filter((item) => item.kind !== 'picture').map((item) => item.text),
    );

    const open = (item: Piece, fresh = false) => {
        setRemoved(null);
        setEditing({ id: item.id, visual: fresh ? blankVisual(item.kind as VisualKind) : readVisual(item), before: item.text, fresh });
    };
    const update = (visual: Visual) => {
        if (!editing) return;
        setEditing({ ...editing, visual });
        const ready = withUnits(visual);
        // Only a version readers can see goes into the article. A picture goes in once it has been asked for.
        if (!visualProblem(ready) && (ready.kind !== 'picture' || ready.id)) commit(replace(editing.id, writeVisual(ready)));
    };
    const close = (restore: boolean) => {
        if (!editing) return;
        const empty = !pieces.find((item) => item.id === editing.id)?.text;
        if (editing.fresh && (restore || empty)) commit(pieces.filter((item) => item.id !== editing.id));
        else if (restore) commit(replace(editing.id, editing.before));
        setEditing(null);
    };
    const remove = (index: number) => {
        setRemoved({ piece: pieces[index], index });
        if (editing?.id === pieces[index].id) setEditing(null);
        const rest = pieces.filter((_, at) => at !== index);
        commit(rest.length ? rest : [textPiece('')]);
    };
    const undo = () => {
        if (!removed) return;
        const next = [...pieces];
        next.splice(Math.min(removed.index, next.length), 0, removed.piece);
        commit(next);
        setRemoved(null);
    };
    const move = (index: number, step: -1 | 1) => {
        const { id } = pieces[index];
        setRemoved(null);
        commit(moveVisual(pieces, index, step, textPiece));
        requestAnimationFrame(() => show(id));
    };
    const show = (id: number) =>
        root.current?.querySelector(`[data-piece="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const add = (kind: VisualKind | 'text') => {
        setAdding(false);
        const added = piece({ kind, text: '' });
        const at = pieces.findIndex((item) => item.id === caret.current?.id);
        const next = [...pieces];
        if (at < 0) next.push(added);
        else {
            const [before, after] = splitAt(pieces[at].text, caret.current?.at ?? 0);
            next.splice(at, 1, { ...pieces[at], text: before }, added, ...(after.trim() ? [textPiece(after)] : []));
        }
        setPieces(next);
        if (kind !== 'text') open(added, true);
        requestAnimationFrame(() => {
            show(added.id);
            root.current?.querySelector<HTMLElement>(`[data-piece="${added.id}"] :is(input, textarea, select)`)?.focus({ preventScroll: true });
        });
    };

    const make = (item: Piece, visual: Extract<Visual, { kind: 'picture' }>, change: string | null) =>
        onMake(visual.description.trim(), visual.id, change, (id) => {
            const next = { ...visual, id };
            setEditing(null);
            return commit(replace(item.id, writeVisual(next)));
        });
    // Pictures made for an earlier cover.
    const old = pieces.flatMap((item) => {
        if (item.kind !== 'picture' || !item.text) return [];
        const visual = readVisual(item) as Extract<Visual, { kind: 'picture' }>;
        const made = issue.pictures.find((picture) => picture.id === visual.id);
        return made && !made.matches ? [{ item, visual }] : [];
    });
    const matchAll = async () => {
        setMatching(true);
        let body = pieces;
        for (const { item, visual } of old) {
            const id = await onMake(visual.description, visual.id, null, (made) => {
                body = replace(item.id, writeVisual({ ...visual, id: made }), body);
                return commit(body);
            });
            if (id === null) break;
        }
        setMatching(false);
    };

    return (
        <div className="nl-body" ref={root} role="group" aria-labelledby={labelledBy} aria-describedby={describedBy}>
            {editable && (
                <div className="nl-body-bar">
                    <button type="button" className="nl-button" aria-expanded={adding} onClick={() => setAdding(!adding)}>
                        <Plus size={14} aria-hidden="true" />
                        Add visual
                    </button>
                    <p>
                        {visuals.length
                            ? `${visuals.length} ${visuals.length === 1 ? 'visual' : 'visuals'} in this article. `
                            : 'No visuals yet. '}
                        A new one goes after the paragraph you last clicked in.
                    </p>
                    {adding && (
                        <ul className="nl-visual-menu">
                            {menu
                                .filter(([kind]) => kind !== 'picture' || issue.pictures_available)
                                .map(([kind, Icon, use]) => (
                                    <li key={kind}>
                                        <button type="button" onClick={() => add(kind)}>
                                            <Icon size={18} aria-hidden="true" />
                                            <b>{kind === 'note' ? 'Note or tip' : visualNames[kind]}</b>
                                            <small>{use}</small>
                                        </button>
                                    </li>
                                ))}
                            <li>
                                <button type="button" onClick={() => add('text')}>
                                    <Type size={18} aria-hidden="true" />
                                    <b>Text</b>
                                    <small>A new paragraph</small>
                                </button>
                            </li>
                        </ul>
                    )}
                </div>
            )}
            {editable && old.length > 0 && !coverBusy && (
                <div className="nl-note is-warning">
                    The cover changed after {old.length === 1 ? 'a picture was' : `${old.length} pictures were`} made, so the styles may differ.{' '}
                    <button type="button" className="nl-link" disabled={busy || matching} onClick={matchAll}>
                        {matching ? 'Asking for new pictures...' : old.length === 1 ? 'Make it again to match' : 'Make them again to match'}
                    </button>
                </div>
            )}
            {pieces.map((item, index) => (
                <div key={item.id} data-piece={item.id}>
                    {removed?.index === index && <Undo removed={removed.piece} onUndo={undo} />}
                    {item.kind === 'text' ? (
                        <textarea
                            className="nl-input nl-body-text"
                            aria-label={index ? 'Article text, continued' : 'Article text'}
                            rows={Math.min(18, 1 + item.text.split('\n').reduce((sum, line) => sum + Math.ceil((line.length + 1) / 85), 0))}
                            readOnly={!editable}
                            value={item.text}
                            onSelect={(event) => {
                                caret.current = { id: item.id, at: event.currentTarget.selectionStart };
                            }}
                            onChange={(event) =>
                                commit(pieces.map((other) => (other.id === item.id ? { ...other, text: event.target.value } : other)))
                            }
                        />
                    ) : (
                        <VisualCard
                            item={item}
                            editing={editing?.id === item.id ? editing : null}
                            preview={previews.get(item.text)}
                            editable={editable}
                            first={index === 0}
                            last={index === pieces.length - 1}
                            busy={busy}
                            issue={issue}
                            coverBusy={coverBusy}
                            onOpen={() => open(item)}
                            onUpdate={update}
                            onClose={close}
                            onMove={(step) => move(index, step)}
                            onRemove={() => remove(index)}
                            onMake={(visual, change) => make(item, visual, change)}
                            onUse={(visual) => commit(replace(item.id, writeVisual(visual)))}
                        />
                    )}
                </div>
            ))}
            {removed && removed.index >= pieces.length && <Undo removed={removed.piece} onUndo={undo} />}
        </div>
    );
}

function Undo({ removed, onUndo }: { removed: Piece; onUndo: () => void }) {
    return (
        <p className="nl-note nl-undo" role="status">
            {visualNames[removed.kind as VisualKind]} deleted.{' '}
            <button type="button" className="nl-link" onClick={onUndo}>
                Undo
            </button>
        </p>
    );
}

function VisualCard({
    item,
    editing,
    preview,
    editable,
    first,
    last,
    busy,
    issue,
    coverBusy,
    onOpen,
    onUpdate,
    onClose,
    onMove,
    onRemove,
    onMake,
    onUse,
}: {
    item: Piece;
    editing: Editing | null;
    preview: string | undefined;
    editable: boolean;
    first: boolean;
    last: boolean;
    busy: boolean;
    issue: Issue;
    coverBusy: boolean;
    onOpen: () => void;
    onUpdate: (visual: Visual) => void;
    onClose: (restore: boolean) => void;
    onMove: (step: -1 | 1) => void;
    onRemove: () => void;
    onMake: (visual: Extract<Visual, { kind: 'picture' }>, change: string | null) => Promise<number | null>;
    onUse: (visual: Visual) => void;
}) {
    const kind = item.kind as VisualKind;
    const name = visualNames[kind];
    const Icon = icons.get(kind) ?? Info;
    const visual = editing?.visual ?? readVisual(item);
    const problem = editing ? visualProblem(withUnits(visual)) : '';
    const tool = (label: string, ToolIcon: LucideIcon, disabled: boolean, onClick: () => void, danger = false) => (
        <button
            type="button"
            className={`nl-icon-button${danger ? ' is-danger' : ''}`}
            aria-label={`${label} ${name.toLowerCase()}`}
            title={label}
            disabled={disabled}
            onClick={onClick}
        >
            <ToolIcon size={15} aria-hidden="true" />
        </button>
    );
    return (
        <section className={`nl-visual${editing ? ' is-editing' : ''}`} aria-label={name}>
            <header>
                <b>
                    <Icon size={15} aria-hidden="true" />
                    {name}
                </b>
                {editable && !editing && (
                    <span>
                        <button type="button" className="nl-button is-small" onClick={onOpen}>
                            <Pencil size={13} aria-hidden="true" />
                            Edit
                        </button>
                        {tool('Move up', ArrowUp, first, () => onMove(-1))}
                        {tool('Move down', ArrowDown, last, () => onMove(1))}
                        {tool('Delete', Trash2, false, onRemove, true)}
                    </span>
                )}
            </header>
            {visual.kind === 'picture' ? (
                <PictureCard
                    visual={visual}
                    editing={!!editing}
                    issue={issue}
                    busy={busy}
                    coverBusy={coverBusy}
                    editable={editable}
                    onChange={onUpdate}
                    onMake={(change) => onMake(visual, change)}
                    onUse={onUse}
                />
            ) : (
                <>
                    {editing && <VisualForm visual={visual} onChange={onUpdate} />}
                    {item.text &&
                        (preview === undefined ? (
                            <p className="nl-visual-loading" role="status">
                                Loading the preview...
                            </p>
                        ) : /<blockquote>|^\s*$/.test(preview) ? (
                            <p className="nl-error">Readers cannot see this visual as it is. Edit it or delete it.</p>
                        ) : (
                            <div className="nl-article nl-visual-preview">
                                <div className="nl-article-body" dangerouslySetInnerHTML={{ __html: preview }} />
                            </div>
                        ))}
                </>
            )}
            {editing && (
                <footer>
                    {problem && (
                        <p className="nl-visual-problem" role="status">
                            {problem}
                        </p>
                    )}
                    <span className="nl-actions">
                        {/* A new picture is finished by making it, so it has no separate Done. */}
                        {!(visual.kind === 'picture' && !visual.id) && (
                            <button type="button" className="nl-button is-blue" disabled={!!problem} onClick={() => onClose(false)}>
                                Done
                            </button>
                        )}
                        <button type="button" className="nl-button" disabled={busy} onClick={() => onClose(true)}>
                            Cancel
                        </button>
                    </span>
                </footer>
            )}
        </section>
    );
}

/** The reader's version of each visual, made by the server from the unsaved text. */
function usePreviews(issue: Issue, texts: string[]): Map<string, string> {
    const [made, setMade] = useState(() => new Map<string, string>());
    const missing = texts.filter((text) => !made.has(text));
    const key = JSON.stringify(missing);
    useEffect(() => {
        const wanted = [...new Set(JSON.parse(key) as string[])].slice(0, 40);
        if (!wanted.length) return;
        let open = true;
        let timer = 0;
        const load = (wait: number, tries: number) => {
            timer = window.setTimeout(async () => {
                try {
                    const { blocks } = await api<{ blocks: string[] }>('/render', 'POST', { blocks: wanted, issue: issue.id });
                    if (open) setMade((current) => new Map([...current, ...wanted.map((text, at): [string, string] => [text, blocks[at] ?? ''])]));
                } catch {
                    // A busy or unreachable server is asked again, a little later each time.
                    if (open && tries < 4) load(3000 * (tries + 1), tries + 1);
                }
            }, wait);
        };
        load(made.size ? 400 : 0, 0);
        return () => {
            open = false;
            window.clearTimeout(timer);
        };
        // The list of missing texts is the only thing that starts a request.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, issue.id]);
    return made;
}
