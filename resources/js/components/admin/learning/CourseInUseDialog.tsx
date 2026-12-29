import { Archive } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

/** Why a course with enrolled people cannot be deleted, and what to do instead. */
export function CourseInUseDialog({ title, enrolled, archived = false, inLibrary = false, actionLabel, onAction, onClose }: {
    title: string;
    enrolled: number;
    archived?: boolean;
    inLibrary?: boolean;
    actionLabel?: string;
    onAction?: () => void;
    onClose: () => void;
}) {
    const people = `${enrolled.toLocaleString('en-US')} ${enrolled === 1 ? 'person is' : 'people are'}`;
    return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
        <DialogContent className="pm-guide-public-shell pm-activity-clear-dialog pm-content-confirm-dialog" showCloseButton={false}>
            <DialogTitle className="pm-activity-clear-dialog-title"><span className="pm-activity-clear-icon"><Archive aria-hidden="true"/></span>This course can’t be deleted</DialogTitle>
            <DialogDescription className="pm-activity-clear-description">
                {people} enrolled in “{title}”. {archived
                    ? 'It is already archived, so new learners cannot join and enrolled learners keep access.'
                    : `${inLibrary ? 'Archive it instead.' : 'Go to the Course library and archive it instead.'} Archiving hides it from new learners, and enrolled learners keep access.`}
            </DialogDescription>
            <div className="pm-activity-clear-actions">
                <button type="button" className="pm-guide-button is-outline pm-activity-clear-cancel" onClick={onClose}>Close</button>
                {!archived && onAction && <button type="button" className="pm-guide-button" onClick={onAction}>{actionLabel}</button>}
            </div>
        </DialogContent>
    </Dialog>;
}
