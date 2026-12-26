import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { FooterAnchor } from '@/components/pm/FooterIdentity';
import type { ReactNode } from 'react';
import type { SiteFooterContent } from '@/types/pmp-public';

/** Keep the compact member layout, using the same saved legal wording and copyright. */
/** `lead` puts a member link (Help Centre) at the start of the same footer bar. */
export function MemberFooter({ content, lead }: { content: SiteFooterContent; lead?: ReactNode }) {
    if (!content.show_member_footer) return null;
    const showNotice = content.show_member_notice && Boolean(content.legal_notice);
    const copyright = content.show_copyright && content.copyright_label ? <span>{content.copyright_label}</span> : null;
    if (!lead && !copyright && !content.member_links.length && !showNotice) return null;
    return <footer className="pm-member-footer" aria-label="Member footer">
        {lead ? <div className="pm-member-footer-start">{lead}{copyright}</div> : copyright}
        {(content.member_links.length > 0 || showNotice) && <nav aria-label="Policies">
            {content.member_links.map((item, index) => <FooterAnchor key={index} href={item.href}>{item.label}</FooterAnchor>)}
            {showNotice && <Dialog>
                <DialogTrigger asChild><button type="button">{content.member_notice_label}</button></DialogTrigger>
                <DialogContent className="pm-member-policy-dialog">
                    <DialogHeader><DialogTitle>{content.member_notice_label}</DialogTitle><DialogDescription>{content.legal_notice}</DialogDescription></DialogHeader>
                    <DialogFooter><DialogClose asChild><button type="button" className="pm-button pm-button-outline">Close</button></DialogClose></DialogFooter>
                </DialogContent>
            </Dialog>}
        </nav>}
    </footer>;
}
