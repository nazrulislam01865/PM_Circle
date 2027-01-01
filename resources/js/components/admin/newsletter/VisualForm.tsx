import { Plus, X } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { visualNames, type Visual } from './visualBlocks';

const swaps: Partial<Record<Visual['kind'], Visual['kind'][]>> = {
    bar: ['bar', 'line', 'pie'],
    line: ['bar', 'line', 'pie'],
    pie: ['bar', 'line', 'pie'],
    flow: ['flow', 'checklist', 'keypoints'],
    checklist: ['flow', 'checklist', 'keypoints'],
    keypoints: ['flow', 'checklist', 'keypoints'],
    stat: ['stat', 'note', 'tip', 'caution'],
    note: ['stat', 'note', 'tip', 'caution'],
    tip: ['stat', 'note', 'tip', 'caution'],
    caution: ['stat', 'note', 'tip', 'caution'],
};

const put = <T,>(list: T[], at: number, value: T) =>
    list.map((item, index) => (index === at ? value : item));
const drop = <T,>(list: T[], at: number) => list.filter((_, index) => index !== at);

function Remove({ label, disabled, onClick }: { label: string; disabled?: boolean; onClick: () => void }) {
    return (
        <button type="button" className="nl-icon-button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
            <X size={14} aria-hidden="true" />
        </button>
    );
}

function Add({ children, disabled, onClick }: { children: ReactNode; disabled?: boolean; onClick: () => void }) {
    return (
        <button type="button" className="nl-button is-small" disabled={disabled} onClick={onClick}>
            <Plus size={13} aria-hidden="true" />
            {children}
        </button>
    );
}

/** Plain fields for every visual except pictures, so nobody has to edit markup. */
export function VisualForm({ visual, onChange }: { visual: Visual; onChange: (next: Visual) => void }) {
    const id = useId();
    const options = swaps[visual.kind];
    return (
        <div className="nl-visual-form">
            {(options || 'title' in visual) && (
                <div className="nl-visual-pair">
                    {options && (
                        <label className="nl-field">
                            Show as
                            <select
                                className="nl-input"
                                value={visual.kind}
                                onChange={(event) => onChange({ ...visual, kind: event.target.value } as Visual)}
                            >
                                {options.map((kind) => (
                                    <option key={kind} value={kind}>
                                        {visualNames[kind]}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    {'title' in visual && (
                        <label className="nl-field">
                            Title (optional)
                            <input
                                className="nl-input"
                                maxLength={120}
                                placeholder="Say what the reader should notice"
                                value={visual.title}
                                onChange={(event) => onChange({ ...visual, title: event.target.value })}
                            />
                        </label>
                    )}
                </div>
            )}
            {visual.kind === 'table' && <TableFields visual={visual} onChange={onChange} />}
            {(visual.kind === 'bar' || visual.kind === 'line' || visual.kind === 'pie' || visual.kind === 'map') && (
                <div className="nl-visual-rows">
                    <div className="nl-visual-row is-head" aria-hidden="true">
                        <span>{visual.kind === 'map' ? 'Concept' : visual.kind === 'line' ? 'Time and unit' : 'Label and unit'}</span>
                        <span>{visual.kind === 'map' ? 'Related to' : visual.kind === 'pie' ? 'Share (%)' : 'Value'}</span>
                    </div>
                    {visual.rows.map((row, at) => (
                        <div className="nl-visual-row" key={at}>
                            {[0, 1].map((side) => (
                                <input
                                    key={side}
                                    className="nl-input"
                                    aria-label={`Row ${at + 1}, ${side ? (visual.kind === 'map' ? 'related to' : 'value') : visual.kind === 'map' ? 'concept' : 'label'}`}
                                    inputMode={side && visual.kind !== 'map' ? 'decimal' : undefined}
                                    maxLength={90}
                                    value={row[side]}
                                    onChange={(event) =>
                                        onChange({ ...visual, rows: put(visual.rows, at, put(row, side, event.target.value) as [string, string]) })
                                    }
                                />
                            ))}
                            <Remove label={`Remove row ${at + 1}`} disabled={visual.rows.length <= 2} onClick={() => onChange({ ...visual, rows: drop(visual.rows, at) })} />
                        </div>
                    ))}
                    <Add disabled={visual.rows.length >= (visual.kind === 'map' ? 6 : 8)} onClick={() => onChange({ ...visual, rows: [...visual.rows, ['', '']] })}>
                        Add row
                    </Add>
                </div>
            )}
            {'items' in visual && (
                <div className="nl-visual-rows">
                    {visual.items.map((item, at) => (
                        <div className="nl-visual-row is-single" key={at}>
                            <input
                                className="nl-input"
                                aria-label={`${visual.kind === 'flow' ? 'Step' : 'Entry'} ${at + 1}`}
                                placeholder={visual.kind === 'flow' ? `Step ${at + 1}` : `Entry ${at + 1}`}
                                maxLength={visual.kind === 'flow' ? 60 : 100}
                                value={item}
                                onChange={(event) => onChange({ ...visual, items: put(visual.items, at, event.target.value) })}
                            />
                            <Remove label={`Remove ${visual.kind === 'flow' ? 'step' : 'entry'} ${at + 1}`} disabled={visual.items.length <= 2} onClick={() => onChange({ ...visual, items: drop(visual.items, at) })} />
                        </div>
                    ))}
                    <Add disabled={visual.items.length >= 6} onClick={() => onChange({ ...visual, items: [...visual.items, ''] })}>
                        {visual.kind === 'flow' ? 'Add step' : 'Add entry'}
                    </Add>
                </div>
            )}
            {(visual.kind === 'stat' || visual.kind === 'note' || visual.kind === 'tip' || visual.kind === 'caution') && (
                <div className="nl-field">
                    <label htmlFor={`${id}-text`}>Text</label>
                    <textarea
                        id={`${id}-text`}
                        className="nl-input"
                        rows={3}
                        value={visual.text}
                        onChange={(event) => onChange({ ...visual, text: event.target.value })}
                    />
                    {visual.kind === 'stat' && <small>Put two stars on each side of the number to make it large, such as **42%**. Name the source in the same sentence.</small>}
                </div>
            )}
            {visual.kind === 'drawing' && (
                <div className="nl-field">
                    <label htmlFor={`${id}-code`}>Drawing code (SVG)</label>
                    <textarea
                        id={`${id}-code`}
                        className="nl-input nl-mono"
                        rows={8}
                        spellCheck={false}
                        value={visual.code}
                        onChange={(event) => onChange({ ...visual, code: event.target.value })}
                    />
                    <small>AI drew this one by hand. Change the words between the &lt;text&gt; tags, or delete it and add a bar chart or flowchart instead.</small>
                </div>
            )}
        </div>
    );
}

function TableFields({ visual, onChange }: { visual: Extract<Visual, { kind: 'table' }>; onChange: (next: Visual) => void }) {
    const columns = visual.rows[0].length;
    return (
        <>
            <div className="nl-visual-grid" tabIndex={0} role="group" aria-label="Table cells">
                <table>
                    <tbody>
                        {visual.rows.map((row, at) => (
                            <tr key={at}>
                                {row.map((cell, side) => (
                                    <td key={side}>
                                        <textarea
                                            className={`nl-input${at ? '' : ' is-strong'}`}
                                            rows={1}
                                            aria-label={at ? `Row ${at}, column ${side + 1}` : `Heading of column ${side + 1}`}
                                            placeholder={at ? '' : `Heading ${side + 1}`}
                                            value={cell}
                                            onChange={(event) => onChange({ ...visual, rows: put(visual.rows, at, put(row, side, event.target.value.replace(/\n/g, ' '))) })}
                                        />
                                    </td>
                                ))}
                                <td>
                                    {at > 0 && (
                                        <Remove label={`Remove row ${at}`} disabled={visual.rows.length <= 2} onClick={() => onChange({ ...visual, rows: drop(visual.rows, at) })} />
                                    )}
                                </td>
                            </tr>
                        ))}
                        <tr>
                            {visual.rows[0].map((_, side) => (
                                <td key={side}>
                                    <button
                                        type="button"
                                        className="nl-link"
                                        disabled={columns <= 2}
                                        onClick={() => onChange({ ...visual, align: drop(visual.align, side), rows: visual.rows.map((row) => drop(row, side)) })}
                                    >
                                        Remove column
                                    </button>
                                </td>
                            ))}
                            <td />
                        </tr>
                    </tbody>
                </table>
            </div>
            <div className="nl-actions">
                <Add disabled={visual.rows.length >= 15} onClick={() => onChange({ ...visual, rows: [...visual.rows, visual.rows[0].map(() => '')] })}>
                    Add row
                </Add>
                <Add disabled={columns >= 6} onClick={() => onChange({ ...visual, align: [...visual.align, '---'], rows: visual.rows.map((row) => [...row, '']) })}>
                    Add column
                </Add>
            </div>
        </>
    );
}
