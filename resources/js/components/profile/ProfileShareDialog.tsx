import { useRef, useState } from 'react';
import type directoryCopy from '@/data/member-directory.json';
import { GrowthDialog } from './GrowthDialog';

type Props = {
    href: string;
    copy: typeof directoryCopy.profileDialogs;
    close: () => void;
};

// href is the public member route, never the current edit/preview URL.
export function ProfileShareDialog({href, copy, close}: Props) {
    const input = useRef<HTMLInputElement>(null);
    const [status, setStatus] = useState('');
    const copyLink = async () => {
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(href);
            setStatus(copy.copied);
        } catch {
            // Non-secure contexts or denied clipboard permission: offer real manual copy.
            input.current?.focus();
            input.current?.select();
            setStatus(copy.copyManually);
        }
    };
    return <GrowthDialog heading={copy.share} close={close}>
        <label>{copy.link}<input ref={input} readOnly type="url" value={href} onFocus={e=>e.target.select()}/></label>
        <button type="button" className="btn" onClick={copyLink}>{copy.copyLink}</button>
        <span role="status" aria-live="polite">{status}</span>
    </GrowthDialog>;
}
