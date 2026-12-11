import { applicationUrl } from '@/lib/application-url';
import { useEffect, useRef, useState } from 'react';
import { Facebook, Linkedin, Share2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { demoCourseHref } from '@/types/learning';

/** One public URL and share experience for every course surface. */
export function CourseShareAction({ slug, title }: { slug: string; title: string }) {
    const [shareUrl, setShareUrl] = useState('');
    const [shareStatus, setShareStatus] = useState('');
    const [shareLink, setShareLink] = useState('');
    const shareTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const shareAttempt = useRef(0);
    useEffect(() => {
        setShareStatus('');
        setShareLink('');
        setShareUrl('');
        return () => {
            shareAttempt.current += 1;
            if (shareTimer.current !== null) clearTimeout(shareTimer.current);
            shareTimer.current = null;
        };
    }, [slug]);
    const encodedUrl = encodeURIComponent(shareUrl);
    const share = async () => {
        const attempt = ++shareAttempt.current;
        if (shareTimer.current !== null) clearTimeout(shareTimer.current);
        shareTimer.current = null;
        setShareStatus('');
        setShareLink('');
        // Share the public course URL, never the member-only workspace URL.
        const publicUrl = new URL(applicationUrl(demoCourseHref(slug)), window.location.origin).href;
        try {
            await navigator.clipboard.writeText(publicUrl);
            if (attempt !== shareAttempt.current) return;
            setShareStatus('Course link copied.');
            shareTimer.current = setTimeout(() => {
                setShareStatus('');
                shareTimer.current = null;
            }, 2500);
        } catch {
            if (attempt !== shareAttempt.current) return;
            setShareLink(publicUrl);
            setShareStatus('Select and copy the course link below.');
        }
    };

    return <div className="pm-course-share-action">
        <Dialog onOpenChange={open => { if (open) setShareUrl(new URL(applicationUrl(demoCourseHref(slug)), window.location.origin).href); }}>
            <DialogTrigger asChild><button type="button" className="pm-home-action" aria-label="Share course" title="Share course"><Share2 size={19} aria-hidden="true" /></button></DialogTrigger>
            <DialogContent className="pm-guide-public-shell pm-course-share-dialog">
                <DialogTitle>Share course</DialogTitle><DialogDescription>Share the public course page.</DialogDescription>
                <div className="pm-course-share-options">
                    <a className="pm-course-social-icon" aria-label="Share on Facebook" title="Facebook" href={applicationUrl(`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`)} target="_blank" rel="noopener noreferrer"><Facebook size={24} aria-hidden="true"/></a>
                    <a className="pm-course-social-icon" aria-label="Share on LinkedIn" title="LinkedIn" href={applicationUrl(`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`)} target="_blank" rel="noopener noreferrer"><Linkedin size={24} aria-hidden="true"/></a>
                    <a className="pm-course-social-icon" aria-label="Share on X" title="X" href={applicationUrl(`https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodeURIComponent(title)}`)} target="_blank" rel="noopener noreferrer"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.9-7.4L5.4 22H2.2l7.2-8.3L1 2h6.4l4.4 6.7L18.9 2ZM17.8 20h1.7L6.4 4H4.6l13.2 16Z"/></svg></a>
                </div>
                <label className="pm-guide-field-label">Course link<input className="pm-guide-control" type="url" readOnly value={shareLink || shareUrl} onFocus={event => event.currentTarget.select()} /></label>
                <button type="button" className="pm-guide-button" onClick={share}>Copy link</button>
                <span className={`pm-course-detail-share-status${shareLink ? ' is-fallback' : ''}`} role="status">{shareStatus}</span>
            </DialogContent>
        </Dialog>
    </div>;
}
