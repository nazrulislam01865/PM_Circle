import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { AcsActions, AcsButton } from './AcsPrimitives';

type Props = {
    open: boolean;
    title: string;
    children: ReactNode;
    confirmLabel: string;
    onConfirm: () => void;
    onClose: () => void;
    busy?: boolean;
};

/**
 * Prototype `modal(title, html)`: heading with a close icon, body copy and one primary action.
 * Uses a native modal dialog, so Esc, focus containment and the top layer come from the browser.
 * A click on the backdrop closes it, as in the prototype.
 */
export function AcsConfirmDialog({
    open,
    title,
    children,
    confirmLabel,
    onConfirm,
    onClose,
    busy = false,
}: Props) {
    const ref = useRef<HTMLDialogElement>(null);
    const heading = useId();

    useEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    return (
        <dialog
            ref={ref}
            className="pm-acs-modal"
            aria-labelledby={heading}
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            onClick={(event) => {
                if (event.target === ref.current) onClose();
            }}
        >
            {open && (
                <>
                    <div className="pm-acs-modal-head">
                        <h3 id={heading}>{title}</h3>
                        <button
                            type="button"
                            className="pm-acs-modal-close"
                            aria-label="Close"
                            onClick={onClose}
                        >
                            <X aria-hidden="true" />
                        </button>
                    </div>
                    {children}
                    <AcsActions>
                        <AcsButton
                            variant="primary"
                            disabled={busy}
                            onClick={onConfirm}
                        >
                            {confirmLabel}
                        </AcsButton>
                    </AcsActions>
                </>
            )}
        </dialog>
    );
}
