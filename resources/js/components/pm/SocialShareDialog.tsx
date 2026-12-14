import { applicationUrl } from '@/lib/application-url';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Copy } from 'lucide-react';
import { SocialBrandIcon } from './SocialBrandIcon';
import { useState, type ReactElement } from 'react';

/** Shares only a caller-supplied public route; no network calls or tracking. */
export function SocialShareDialog({ href, title, trigger, open, onOpenChange }: {
    href: string;
    title: string;
    trigger?: ReactElement;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
}) {
    return <Dialog open={open} onOpenChange={onOpenChange}>
        {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
        <DialogContent className="pm-guide-public-shell pm-course-share-dialog">
            <DialogTitle>Share</DialogTitle>
            <DialogDescription>Share this page with your network.</DialogDescription>
            <ShareOptions key={href} href={href} title={title}/>
        </DialogContent>
    </Dialog>;
}

function ShareOptions({ href, title }: { href: string; title: string }) {
    const [status, setStatus] = useState('');
    const url = new URL(applicationUrl(href), window.location.origin).href;
    const encodedUrl = encodeURIComponent(url);
    const encodedTitle = encodeURIComponent(title);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(url);
            setStatus('Link copied.');
        } catch {
            setStatus('Select and copy the link below.');
        }
    };
    const options = [
        { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`, icon: <SocialBrandIcon brand="facebook"/> },
        { name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`, icon: <SocialBrandIcon brand="linkedin"/> },
        { name: 'X', href: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`, icon: <SocialBrandIcon brand="x"/> },
        { name: 'WhatsApp', href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`, icon: <SocialBrandIcon brand="whatsapp"/> },
        { name: 'Telegram', href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`, icon: <SocialBrandIcon brand="telegram"/> },
    ];
    return <>
        <div className="pm-social-share-options">
            {options.map(option => <a key={option.name} href={option.href} target="_blank" rel="noopener noreferrer" aria-label={`Share on ${option.name}`} title={option.name}>{option.icon}<span>{option.name}</span></a>)}
            <button type="button" onClick={copy} aria-label="Copy link"><Copy size={22}/><span>Copy link</span></button>
        </div>
        <label className="pm-guide-field-label">Page link<input className="pm-guide-control" type="url" readOnly value={url} onFocus={event => event.currentTarget.select()}/></label>
        {status && <p className="pm-course-detail-share-status" role="status">{status}</p>}
    </>;
}
