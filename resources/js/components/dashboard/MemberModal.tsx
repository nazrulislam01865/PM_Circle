import { useEffect, useId, useRef, type ReactNode } from 'react';
import { GrowthMobileIcon } from '@/components/pm/GrowthMobileIcon';
import '@/../css/pm-prototype-guest-menu.css';

/** The prototype's centred modal (the public Explore dialog's frame), used by the member header's
 *  account, notifications and search dialogs. Native modal: focus stays inside, Escape and backdrop close it,
 *  and focus returns to the button that opened it. */
export function MemberModal({ id, title, closeLabel = 'Close', className, onClose, children }: { id?: string; title: string; closeLabel?: string; className?: string; onClose: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        el.showModal();
        return () => {
            if (el.open) el.close();
            if (trigger?.isConnected) trigger.focus({ preventScroll: true });
        };
    }, []);
    return <dialog ref={ref} id={id} className={`pm-prototype-guest-dialog pm-member-modal${className ? ` ${className}` : ''}`} aria-labelledby={titleId}
        onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => {
            if (event.target !== event.currentTarget) return;
            const r = event.currentTarget.getBoundingClientRect();
            if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) onClose();
        }}>
        <section className="pm-prototype-guest-modal">
            <div className="pm-prototype-guest-modal-head">
                <h2 id={titleId}>{title}</h2>
                <button type="button" aria-label={closeLabel} onClick={onClose}><GrowthMobileIcon name="close"/></button>
            </div>
            {children}
        </section>
    </dialog>;
}
