import { EditorialIcon } from '@/components/pm/EditorialIcon';
import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { Mail, MessageCircle, MessageSquare, X } from 'lucide-react';
import { useState } from 'react';

/** Live-agent backend is not installed. Never represent fixed office hours as online agents. */
export function ContactChat({ hours, copy }: { hours: string; copy: typeof import('@/data/public-support.json')['chat'] }) {
    const [open, setOpen] = useState(false);
    return <div className="pm-contact-live-root">
        {open && <section className="pm-contact-chat-popover" aria-label="PMwaypoint live chat">
            <div className="pm-contact-chat-top"><span><EditorialIcon src={copy.icon} size={17}><MessageCircle size={17} aria-hidden="true"/></EditorialIcon> {copy.title}</span><span className="pm-contact-chat-status"><i/> Offline</span><button type="button" onClick={() => setOpen(false)} aria-label="Close live chat"><X size={18}/></button></div>
            <div className="pm-contact-chat-body"><strong>{copy.intro}</strong><p>{copy.description}</p><p>{copy.hoursLabel} {hours}</p><button type="button" onClick={() => { setOpen(false); document.getElementById('pm-contact-name')?.focus(); }}>{copy.actionLabel}</button></div>
        </section>}
        <button type="button" className="pm-contact-chat-launcher" aria-expanded={open} aria-label={open ? 'Close live chat' : 'Open live chat information'} onClick={() => setOpen(value => !value)}><EditorialIcon src={copy.icon} size={20}><MessageCircle size={20} aria-hidden="true"/></EditorialIcon> {copy.launcher}</button>
    </div>;
}

export function ContactSupportCards({ email, hours, copy }: { email: string | null; hours: string; copy: typeof import('@/data/public-support.json')['contactCards'] }) {
    return <div className="pm-contact-support-stack">
        <section className="pm-contact-card pm-contact-support-card"><h2>{copy.emailTitle}</h2>
            <div className="pm-contact-support-detail"><span className="pm-contact-support-icon"><EditorialIcon src={copy.emailIcon} size={22}><Mail aria-hidden="true" size={22}/></EditorialIcon></span>
                <div>{email ? <a href={applicationUrl(`mailto:${email}`)}>{email}</a> : <strong>Support email not configured</strong>}<small>{email ? copy.emailLabel : 'A verified support address will appear here'}</small></div>
            </div>
        </section>
        <section className="pm-contact-card pm-contact-support-card"><div className="pm-contact-chat-card-heading"><h2>{copy.chatTitle}</h2><span className="pm-contact-offline"><i/> Offline</span></div>
            <div className="pm-contact-chat-card-bottom"><EditorialIcon src={copy.chatIcon} size={24}><MessageSquare size={24} aria-hidden="true"/></EditorialIcon><span>{hours}</span><Link href={applicationUrl("/contact#pm-contact-form-heading")} className="pm-contact-chat-card-link">{copy.formLabel}</Link></div>
        </section>
    </div>;
}
