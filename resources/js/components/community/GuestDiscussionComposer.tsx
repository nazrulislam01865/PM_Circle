import { Pencil } from 'lucide-react';
import type { RequestToJoin } from '@/components/home/HomeEngagement';

/** Shared public discussion entry point; guests join before posting. */
export function GuestDiscussionComposer({ onJoin, label = 'Start a discussion' }: {
    onJoin: RequestToJoin;
    label?: string;
}) {
    return <button type="button" className="pm-v2-compose" onClick={() => onJoin('start a discussion')}>
        <span aria-hidden="true">PM</span><span><Pencil aria-hidden="true"/> {label}</span>
    </button>;
}
