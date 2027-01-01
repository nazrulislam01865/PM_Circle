import { useEffect, useState } from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { api, ApiError, errorText } from './api';
import {
    CanvasArticle,
    deviceOptions,
    PreviewCanvas,
    Segments,
    type Device,
} from './PreviewCanvas';
import type { Article } from './ArticleView';
import type { Issue } from './types';
import { useReturnFocus } from './useReturnFocus';

const frame = {
    overlayClassName: 'nl-overlay',
    closeClassName: 'nl-dialog-close',
};

/** Shows the text in the editor, saved or not. The server only converts it to safe HTML. */
export function EditorPreview({
    article,
    issue,
    body,
    timezone,
    unsaved,
    onClose,
}: {
    issue: number;
    article: Omit<Article, 'html' | 'contents'>;
    body: string;
    timezone: string;
    unsaved: boolean;
    onClose: () => void;
}) {
    const returnFocus = useReturnFocus();
    const [device, setDevice] = useState<Device>('desktop');
    const [rendered, setRendered] = useState<Pick<
        Article,
        'html' | 'contents'
    > | null>(null);
    const [error, setError] = useState('');
    useEffect(() => {
        let open = true;
        api<Pick<Article, 'html' | 'contents'>>('/render', 'POST', { body_markdown: body, issue })
            .then((result) => open && setRendered(result))
            .catch((failure) => open && setError(errorText(failure)));
        return () => {
            open = false;
        };
    }, [body, issue]);
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                className="nl-dialog is-preview"
                {...frame}
                onCloseAutoFocus={returnFocus}
            >
                <div className="nl-dialog-heading">
                    <DialogTitle>Private preview</DialogTitle>
                    <DialogDescription>
                        {unsaved
                            ? 'Includes your unsaved changes. Nothing is published.'
                            : 'The saved revision. Nothing is published.'}
                    </DialogDescription>
                </div>
                <Segments
                    label="Viewport"
                    value={device}
                    options={deviceOptions}
                    onChange={setDevice}
                />
                {error ? (
                    <p className="nl-error" role="alert">
                        {error}
                    </p>
                ) : rendered === null ? (
                    <p role="status">Preparing the preview...</p>
                ) : (
                    <PreviewCanvas device={device} timezone={timezone}>
                        <CanvasArticle article={{ ...article, ...rendered }} />
                    </PreviewCanvas>
                )}
            </DialogContent>
        </Dialog>
    );
}

type Check = { blocking: string[]; warnings: string[]; issue: Issue };

/** Nothing is published until the server has checked this exact revision and confirmed the result. */
export function ApproveDialog({
    issue,
    timezone,
    onChecked,
    onDone,
    onConflict,
    onClose,
}: {
    issue: Issue;
    timezone: string;
    onChecked: (issue: Issue) => void;
    onDone: (issue: Issue, notice: string) => void;
    onConflict: (message: string) => void;
    onClose: () => void;
}) {
    const returnFocus = useReturnFocus();
    const [check, setCheck] = useState<Check | null>(null);
    const [override, setOverride] = useState(false);
    const [later, setLater] = useState(false);
    const [schedule, setSchedule] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const live = issue.status === 'published';
    const { id, revision } = issue;

    useEffect(() => {
        let open = true;
        api<Check>(`/issues/${id}/check`, 'POST', { revision })
            .then((result) => {
                if (!open) return;
                setCheck(result);
                onChecked(result.issue);
            })
            .catch((failure) => {
                if (!open) return;
                if (failure instanceof ApiError && failure.status === 409)
                    onConflict(failure.message);
                else setError(errorText(failure));
            });
        return () => {
            open = false;
        };
        // The check belongs to one revision; callbacks do not change its answer.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, revision]);

    async function publish() {
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            const next = (
                await api<{ issue: Issue }>(`/issues/${id}/approve`, 'POST', {
                    revision,
                    override,
                    publication_at: later ? schedule : null,
                })
            ).issue;
            onDone(
                next,
                live
                    ? 'The update is live.'
                    : next.status === 'published'
                      ? 'Published.'
                      : later
                        ? 'Approved and scheduled.'
                        : 'Approved. It publishes when the hero visual is ready.',
            );
        } catch (failure) {
            if (
                failure instanceof ApiError &&
                failure.status === 409 &&
                !Object.keys(failure.fields).length
            )
                onConflict(failure.message);
            else setError(errorText(failure));
            setBusy(false);
        }
    }

    return (
        <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
            <DialogContent
                className="nl-dialog"
                {...frame}
                onCloseAutoFocus={returnFocus}
            >
                <div className="nl-dialog-heading">
                    <DialogTitle>
                        {live ? 'Publish this update?' : 'Approve & publish?'}
                    </DialogTitle>
                    <DialogDescription>
                        {issue.title} (revision {revision}).{' '}
                        {live
                            ? 'It replaces the version readers see now.'
                            : 'It goes on the public newsletter page. No email is sent.'}
                    </DialogDescription>
                </div>
                {!check && !error && (
                    <p role="status">
                        Checking safety, confidence and sources...
                    </p>
                )}
                {check && check.blocking.length > 0 && (
                    <div className="nl-note is-danger" role="alert">
                        <strong>This cannot be published yet</strong>
                        <ul>
                            {check.blocking.map((item) => (
                                <li key={item}>{item}</li>
                            ))}
                        </ul>
                    </div>
                )}
                {check && !check.blocking.length && (
                    <>
                        {check.warnings.length > 0 && (
                            <div className="nl-note is-warning">
                                <strong>Review before publishing</strong>
                                <ul>
                                    {check.warnings.map((item) => (
                                        <li key={item}>{item}</li>
                                    ))}
                                </ul>
                                <label className="nl-check">
                                    <input
                                        type="checkbox"
                                        checked={override}
                                        onChange={(event) =>
                                            setOverride(event.target.checked)
                                        }
                                    />
                                    I reviewed this and want to publish anyway
                                </label>
                            </div>
                        )}
                        {!live && (
                            <div className="nl-schedule">
                                <label className="nl-check">
                                    <input
                                        type="checkbox"
                                        checked={later}
                                        onChange={(event) =>
                                            setLater(event.target.checked)
                                        }
                                    />
                                    Publish later
                                </label>
                                {later && (
                                    <input
                                        type="datetime-local"
                                        className="nl-input"
                                        aria-label={`Publication time (${timezone})`}
                                        value={schedule}
                                        onChange={(event) =>
                                            setSchedule(event.target.value)
                                        }
                                    />
                                )}
                                {later && <small>{timezone}</small>}
                            </div>
                        )}
                    </>
                )}
                {error && (
                    <p className="nl-error" role="alert">
                        {error}
                    </p>
                )}
                <footer className="nl-dialog-footer">
                    <span />
                    <div>
                        <button
                            type="button"
                            className="nl-button"
                            disabled={busy}
                            onClick={onClose}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="nl-button is-green-solid"
                            disabled={
                                busy ||
                                !check ||
                                check.blocking.length > 0 ||
                                (check.warnings.length > 0 && !override) ||
                                (later && !schedule)
                            }
                            onClick={publish}
                        >
                            {busy
                                ? 'Publishing...'
                                : live
                                  ? 'Publish update'
                                  : later
                                    ? 'Approve & schedule'
                                    : 'Publish now'}
                        </button>
                    </div>
                </footer>
            </DialogContent>
        </Dialog>
    );
}

export function UnsavedDialog({
    busy,
    onSave,
    onDiscard,
    onCancel,
}: {
    busy: boolean;
    onSave: () => void;
    onDiscard: () => void;
    onCancel: () => void;
}) {
    const returnFocus = useReturnFocus();
    return (
        <Dialog open onOpenChange={(open) => !open && !busy && onCancel()}>
            <DialogContent
                className="nl-dialog"
                {...frame}
                onCloseAutoFocus={returnFocus}
            >
                <div className="nl-dialog-heading">
                    <DialogTitle>Save your changes?</DialogTitle>
                    <DialogDescription>
                        This article has edits that are not saved.
                    </DialogDescription>
                </div>
                <footer className="nl-dialog-footer">
                    <button
                        type="button"
                        className="nl-button is-danger"
                        disabled={busy}
                        onClick={onDiscard}
                    >
                        Discard
                    </button>
                    <div>
                        <button
                            type="button"
                            className="nl-button"
                            disabled={busy}
                            onClick={onCancel}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="nl-button is-blue"
                            disabled={busy}
                            onClick={onSave}
                        >
                            {busy ? 'Saving...' : 'Save'}
                        </button>
                    </div>
                </footer>
            </DialogContent>
        </Dialog>
    );
}
