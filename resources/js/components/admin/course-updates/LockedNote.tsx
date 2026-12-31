import { Lock } from 'lucide-react';
import { count, type LockedDetails } from './types';

export const PLAN_RANK: Record<string, number> = { free: 0, paid: 1, pro: 2 };

/** Above the fields that stay once someone has joined, so nobody wonders why they cannot type in them. */
export function LockedNote({ locked, unlocked, onUnlock, language = false }: { locked: LockedDetails; unlocked: boolean; onUnlock: () => void; language?: boolean }) {
    const names = language && locked.language ? 'name, category, level and language' : 'name, category and level';
    return <div className="pm-lock-note" role="note">
        <Lock size={17} aria-hidden="true" />
        <div>
            <p><strong>{count(locked.learners, 'learner')} joined this course.</strong>{' '}
                {unlocked
                    ? `You unlocked its ${names}. If you change one, you will be asked for a reason when you publish.`
                    : `Its ${names} are locked, so it stays the course they signed up for. The access plan can only become easier to get. Everything else can be edited.`}</p>
            {locked.canChange && !unlocked && <button type="button" className="pm-lock-unlock" onClick={onUnlock}>Super admin: unlock to correct a mistake</button>}
        </div>
    </div>;
}

export function LockedTag() {
    return <em className="pm-lock-tag"><Lock size={12} aria-hidden="true" /> Locked</em>;
}
