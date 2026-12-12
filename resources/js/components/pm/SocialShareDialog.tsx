import { applicationUrl } from '@/lib/application-url';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Copy, Facebook, Linkedin, MessageCircle, Send } from 'lucide-react';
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
        { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`, icon: <Facebook size={22}/> },
        { name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`, icon: <Linkedin size={22}/> },
        { name: 'X', href: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`, icon: <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.9-7.4L5.4 22H2.2l7.2-8.3L1 2h6.4l4.4 6.7L18.9 2ZM17.8 20h1.7L6.4 4H4.6l13.2 16Z"/></svg> },
        { name: 'WhatsApp', href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`, icon: <MessageCircle size={22}/> },
        { name: 'Telegram', href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`, icon: <Send size={22}/> },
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
