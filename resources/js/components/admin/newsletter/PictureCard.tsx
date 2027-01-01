import { RotateCw, Sparkles } from 'lucide-react';
import { useId, useState } from 'react';
import { GenerationProgress, GenerationUsage } from '@/components/admin/ai/GenerationUsage';
import { dateTime } from './api';
import type { ArticlePicture, Issue } from './types';
import type { Visual } from './visualBlocks';

type Picture = Extract<Visual, { kind: 'picture' }>;

/** True while a picture is on its way, including one that waits for a cover still being made. */
export const pictureMaking = (picture: ArticlePicture | undefined, coverBusy: boolean) =>
    !!picture && (['queued', 'running'].includes(picture.status) || (picture.status === 'waiting' && coverBusy));

export function PictureCard({
    visual,
    editing,
    issue,
    busy,
    coverBusy,
    editable,
    onChange,
    onMake,
    onUse,
}: {
    visual: Picture;
    editing: boolean;
    issue: Issue;
    busy: boolean;
    coverBusy: boolean;
    editable: boolean;
    onChange: (next: Picture) => void;
    onMake: (change: string | null) => Promise<number | null>;
    onUse: (next: Picture) => void;
}) {
    const id = useId();
    const [change, setChange] = useState('');
    const [asking, setAsking] = useState<'new' | 'change' | null>(null);
    const picture = issue.pictures.find((item) => item.id === visual.id);
    const making = pictureMaking(picture, coverBusy);
    const waiting = picture?.status === 'waiting' && !coverBusy;
    const earlier = picture
        ? issue.pictures.filter((item) => item.slot === picture.slot && item.url && item.id !== picture.id)
        : [];
    const ask = async (kind: 'new' | 'change') => {
        setAsking(kind);
        if ((await onMake(kind === 'change' ? change.trim() : null)) !== null) setChange('');
        setAsking(null);
    };
    const again = (
        <button type="button" className="nl-button is-blue" disabled={busy || making || visual.description.trim().length < 5} onClick={() => ask('new')}>
            <RotateCw size={13} aria-hidden="true" />
            {asking === 'new' ? 'Asking...' : picture ? (picture.url ? 'Make a new version' : 'Make it again') : 'Make picture'}
        </button>
    );
    return (
        <div className="nl-picture">
            {picture?.url && (
                <figure>
                    <img src={picture.url} alt={visual.description} width={1536} height={864} loading="lazy" />
                    {visual.caption && !editing && <figcaption>{visual.caption}</figcaption>}
                </figure>
            )}
            {making && (
                <GenerationProgress
                    title={picture?.status === 'waiting' ? 'Waiting for the cover, so the picture can match it' : picture?.status === 'queued' ? 'Picture queued' : 'Making the picture'}
                    queued={picture?.status !== 'running'}
                    usage={picture?.usage}
                />
            )}
            {waiting && (
                <div className="nl-note is-warning">
                    This picture was not made, because the article has no AI cover to match. Make a cover above and the picture follows by itself, or make it now without one.
                </div>
            )}
            {picture?.message && (
                <p className="nl-error" role="alert">
                    {picture.message} Readers do not see it.
                </p>
            )}
            {!picture && visual.id !== null && <p className="nl-error">This picture no longer exists. Make it again or delete it.</p>}
            {!editing && !picture?.url && <p className="nl-visual-text">{visual.description}</p>}
            {!editing && editable && !making && !picture?.url && <div className="nl-actions">{again}</div>}
            {editing && (
                <div className="nl-visual-form">
                    <div className="nl-field">
                        <label htmlFor={`${id}-scene`}>What the picture shows</label>
                        <textarea
                            id={`${id}-scene`}
                            className="nl-input"
                            rows={2}
                            maxLength={300}
                            placeholder="For example: two planners compare a printed schedule beside a loading dock"
                            value={visual.description}
                            onChange={(event) => onChange({ ...visual, description: event.target.value.replace(/\n/g, ' ') })}
                        />
                        <small>AI draws from this, and screen readers read it aloud. The style comes from the cover.</small>
                    </div>
                    <label className="nl-field">
                        Caption (optional)
                        <input
                            className="nl-input"
                            maxLength={200}
                            value={visual.caption}
                            onChange={(event) => onChange({ ...visual, caption: event.target.value })}
                        />
                    </label>
                    <div className="nl-actions">{again}</div>
                    {picture?.url && (
                        <div className="nl-visual-change">
                            <label className="nl-field">
                                Or change only one thing
                                <input
                                    className="nl-input"
                                    maxLength={500}
                                    placeholder="For example: remove the laptop"
                                    value={change}
                                    onChange={(event) => setChange(event.target.value)}
                                />
                            </label>
                            <button type="button" className="nl-button" disabled={busy || making || change.trim().length < 3} onClick={() => ask('change')}>
                                <Sparkles size={13} aria-hidden="true" />
                                {asking === 'change' ? 'Asking...' : 'Change with AI'}
                            </button>
                        </div>
                    )}
                </div>
            )}
            {editable && earlier.length > 0 && !making && (
                <details className="nl-picture-versions">
                    <summary>
                        Other versions ({earlier.length})
                    </summary>
                    <ul>
                        {earlier.map((item) => (
                            <li key={item.id}>
                                <img src={item.url ?? ''} alt={item.description} width={1536} height={864} loading="lazy" />
                                <small>{dateTime(item.created_at)}</small>
                                <button type="button" className="nl-button is-small" disabled={busy} onClick={() => (editing ? onChange : onUse)({ ...visual, id: item.id, description: item.description })}>
                                    Use this one
                                </button>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            {editable && !making && <GenerationUsage usage={picture?.usage} />}
        </div>
    );
}
