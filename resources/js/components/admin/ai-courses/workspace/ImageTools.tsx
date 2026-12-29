import { applicationUrl } from '@/lib/application-url';
import type { AcsDraft, AcsImageVersion } from '@/types/ai-courses';
import { router } from '@inertiajs/react';
import { useState, type ReactNode } from 'react';
import { AcsConfirmDialog } from '../AcsConfirmDialog';
import { AcsTextarea } from '../AcsField';
import { AcsActions, AcsButton, AcsState } from '../AcsPrimitives';
import { acsUrl } from '../routes';
import { stay } from './types';

/** Every version made so far. Opening one only shows it; it is used after a second, explicit choice. */
export function ImageVersions({ versions, label, busy, canUse, onUse }: {
    versions: AcsImageVersion[];
    label: string;
    busy: boolean;
    canUse: boolean;
    onUse: (version: AcsImageVersion) => void;
}) {
    const [openId, setOpenId] = useState<string | null>(null);
    // One version that is in use needs no list; one that is not in use can still be brought back.
    if (!versions.length || (versions.length === 1 && versions[0].current)) return null;
    const open = versions.find((version) => version.id === openId && !version.current);
    return (
        <div className="pm-acs-versions" role="group" aria-label={`Versions of ${label}`}>
            <p className="pm-acs-small"><b>Versions</b> · Click one to look at it. Going back is free.</p>
            <ul>
                {versions.map((version) => (
                    <li key={version.id}>
                        <button type="button" aria-pressed={open ? open.id === version.id : version.current}
                            onClick={() => setOpenId(version.current || openId === version.id ? null : version.id)}>
                            <img src={applicationUrl(version.url)} alt="" loading="lazy" />
                            <span>{version.current ? `Version ${version.number} · in use` : `Version ${version.number}`}</span>
                        </button>
                    </li>
                ))}
            </ul>
            {open && (
                <div className="pm-acs-version-open">
                    <img src={applicationUrl(open.url)} alt={`Version ${open.number} of ${label}`} />
                    <p className="pm-acs-small">
                        {open.change ? `Edited: ${open.change}` : open.description || 'Made without a description.'}
                    </p>
                    <AcsActions>
                        <AcsButton onClick={() => setOpenId(null)}>Close</AcsButton>
                        {canUse && <AcsButton variant="primary" disabled={busy} onClick={() => { onUse(open); setOpenId(null); }}>Use version {open.number}</AcsButton>}
                    </AcsActions>
                </div>
            )}
        </div>
    );
}

/** Two ways to change an image that exists: edit it, or make a new one. Without an image only the second is offered. */
export function ImageChange({ name, canEdit, busy, onEdit, children }: {
    name: string;
    canEdit: boolean;
    busy: boolean;
    onEdit: (change: string, done: () => void) => void;
    children: ReactNode;
}) {
    const [mode, setMode] = useState<'edit' | 'new'>('edit');
    const [change, setChange] = useState('');
    if (!canEdit) return <>{children}</>;
    return (
        <div className="pm-acs-stack pm-acs-form">
            <div className="pm-acs-image-modes" role="group" aria-label="How to change the image">
                <button type="button" aria-pressed={mode === 'edit'} onClick={() => setMode('edit')}>Edit image</button>
                <button type="button" aria-pressed={mode === 'new'} onClick={() => setMode('new')}>Make a new one</button>
            </div>
            {mode === 'new' ? children : (
                <>
                    <AcsTextarea label="What should change?" name={`change-${name}`} maxLength={500} rows={2} value={change} disabled={busy}
                        placeholder="E.g. Make the walls lighter and remove the second desk" onChange={(event) => setChange(event.target.value)} />
                    <p className="pm-acs-small">Everything else stays the same. This is a paid image request, and the current version is kept.</p>
                    <AcsActions>
                        <AcsButton variant="primary" disabled={busy || !change.trim()} onClick={() => onEdit(change.trim(), () => setChange(''))}>
                            {busy ? 'Requesting…' : 'Apply edit'}
                        </AcsButton>
                    </AcsActions>
                </>
            )}
        </div>
    );
}

/** Tells the author when lesson pictures wait for the cover, or no longer look like it, with one button for all of them. */
export function PictureSetNotice({ draft, canGenerate }: { draft: AcsDraft; canGenerate: boolean }) {
    const [busy, setBusy] = useState(false);
    const [asking, setAsking] = useState(false);
    const [error, setError] = useState('');
    const open = draft.stage !== 'approved' && draft.stage !== 'published';
    const pictures = draft.lessons.flatMap((lesson) => lesson.pictures);
    const missing = pictures.filter((picture) => picture.status === 'suggested').length;
    const different = pictures.filter((picture) => !picture.matchesCover && !['queued', 'running', 'unknown'].includes(picture.status)).length;
    const waiting = draft.pictureSet?.waiting ?? null;
    if (!open || !draft.cover?.enabled || (!missing && !different)) return null;
    const count = (total: number) => `${total} lesson ${total === 1 ? 'picture' : 'pictures'}`;
    const send = (mode: 'missing' | 'match') => {
        setError('');
        router.post(acsUrl.pictures(draft.id), { mode }, {
            ...stay,
            onStart: () => setBusy(true),
            onError: (errors) => setError(String(errors.picture ?? Object.values(errors)[0] ?? 'Could not request the pictures.')),
            onFinish: () => { setBusy(false); setAsking(false); },
        });
    };
    return (
        <>
            {missing > 0 && waiting && (
                <div className="pm-acs-reading-notice" role="status">
                    <span>
                        <b>{count(missing)} waiting for the course cover</b>
                        <small className="pm-acs-small">
                            {waiting === 'cover_pending' ? 'The cover is being made. Approve it and the pictures are made to match.'
                                : waiting === 'cover_unapproved' ? 'Approve the cover below and the pictures are made in the same style, with the same characters.'
                                : 'Make and approve a cover below, so every picture gets the same style and characters.'}
                        </small>
                    </span>
                    {canGenerate && waiting !== 'cover_pending' && (
                        <AcsButton disabled={busy} onClick={() => send('missing')}>{waiting === 'cover_missing' ? `Make ${missing === 1 ? 'it' : 'them'} without a cover` : `Make ${missing === 1 ? 'it' : 'them'} now`}</AcsButton>
                    )}
                </div>
            )}
            {different > 0 && waiting !== 'cover_pending' && (
                <div className="pm-acs-reading-notice" role="status">
                    <span>
                        <b>{count(different)} may not match the cover</b>
                        <small className="pm-acs-small">Made before this cover was in use. The current versions are kept.</small>
                    </span>
                    {canGenerate && <AcsButton disabled={busy} onClick={() => setAsking(true)}>Remake to match</AcsButton>}
                </div>
            )}
            {error && <AcsState tone="warning" role="alert">{error}</AcsState>}
            <AcsConfirmDialog open={asking} title={`Remake ${count(different)}?`} confirmLabel="Remake to match" busy={busy}
                onConfirm={() => send('match')} onClose={() => setAsking(false)}>
                <p>Each one is a paid image request. You check every new picture before learners see it, and you can go back to the earlier version.</p>
            </AcsConfirmDialog>
        </>
    );
}
