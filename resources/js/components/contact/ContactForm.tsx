import { trd } from '@/lib/i18n';
import { applicationUrl } from '@/lib/application-url';
import { useForm } from '@inertiajs/react';
import { useRef, useState, type FormEvent } from 'react';
import { FormField } from '@/components/pm/FormField';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { AttachmentField } from './AttachmentField';
import { GoogleRecaptchaCheckbox } from './GoogleRecaptchaCheckbox';

type ContactData = Record<'name'|'email'|'topic'|'subject'|'message'|'recaptcha_token'|'website', string> & { attachment: File | null };
type Props = { topics: string[]; available: boolean; recaptchaSiteKey: string | null; supportEmail: string | null; copy: typeof import('@/data/public-support.json')['form'] };
export function ContactForm({ topics, available, recaptchaSiteKey, supportEmail, copy }: Props) {
    const form = useForm<ContactData>({ name: '', email: '', topic: '', subject: '', message: '', recaptcha_token: '', website: '', attachment: null });
    const sending = useRef(false);
    const [captchaError, setCaptchaError] = useState('');
    const [captchaResetKey, setCaptchaResetKey] = useState(0);
    const ready = available && Boolean(recaptchaSiteKey);
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!ready || sending.current || form.processing) return;
        if (!form.data.topic) { form.setError('topic', 'Please choose a topic.'); return; }
        if (!form.data.recaptcha_token) { setCaptchaError('Complete the verification before sending your message.'); return; }
        sending.current = true;
        form.post(applicationUrl('/contact'), {
            preserveScroll: true,
            onSuccess: () => form.reset('name', 'email', 'topic', 'subject', 'message', 'website', 'attachment'),
            onFinish: () => { sending.current = false; form.setData('recaptcha_token', ''); setCaptchaResetKey(n => n + 1); },
        });
    }
    const field = (name: Exclude<keyof ContactData, 'attachment'>) => ({
        name, id: 'pm-contact-'+name, value: form.data[name],
        'aria-invalid': Boolean(form.errors[name]), 'aria-describedby': form.errors[name] ? 'pm-contact-'+name+'-error' : undefined,
    });
    return <form className="stack pm-launch-form pm-member-support-form" onSubmit={submit}>
        <FormField htmlFor="pm-contact-name" label={copy.nameLabel} error={form.errors.name}><input {...field('name')} autoComplete="name" minLength={2} maxLength={120} required placeholder={copy.namePlaceholder} onChange={e=>form.setData('name',e.target.value)}/></FormField>
        <FormField htmlFor="pm-contact-email" label={copy.emailLabel} error={form.errors.email}><input {...field('email')} type="email" autoComplete="email" maxLength={254} required placeholder={copy.emailPlaceholder} onChange={e=>form.setData('email',e.target.value)}/></FormField>
        <FormField htmlFor="pm-contact-topic" label={copy.topicLabel} error={form.errors.topic} hint={copy.topicHint}><PMDropdown id="pm-contact-topic" name="topic" value={form.data.topic}
            options={topics.map(t => ({value:t,label:t}))} onValueChange={v=>{form.setData('topic',v);form.clearErrors('topic');}}
            required invalid={Boolean(form.errors.topic)} aria-describedby={form.errors.topic ? 'pm-contact-topic-error' : 'pm-contact-topic-hint'} placeholder={copy.topicPlaceholder}/></FormField>
        <FormField htmlFor="pm-contact-subject" label={copy.subjectLabel} error={form.errors.subject}><input {...field('subject')} minLength={3} maxLength={180} required placeholder={copy.subjectPlaceholder} onChange={e=>form.setData('subject',e.target.value)}/></FormField>
        <FormField htmlFor="pm-contact-message" label={copy.messageLabel} error={form.errors.message} hint={copy.messageHint}><textarea {...field('message')} className="pm-textarea" rows={5} required minLength={10} maxLength={5000} placeholder={trd(copy.messagePlaceholder)} onChange={e=>form.setData('message',e.target.value)}/></FormField>
        <AttachmentField id="pm-contact-attachment" file={form.data.attachment} onChange={file => form.setData('attachment', file)} error={form.errors.attachment} disabled={form.processing}/>
        <div hidden aria-hidden="true"><label htmlFor="pm-contact-website">Website</label><input {...field('website')} tabIndex={-1} autoComplete="off" onChange={e=>form.setData('website',e.target.value)}/></div>
        {ready && recaptchaSiteKey ? <GoogleRecaptchaCheckbox siteKey={recaptchaSiteKey} resetKey={captchaResetKey} onError={setCaptchaError}
            onVerify={token=>{form.setData('recaptcha_token',token); if(token){form.clearErrors('recaptcha_token');setCaptchaError('');}}}/> :
            <p role="status" className="notice">The public support form is temporarily unavailable. {supportEmail ? <>Email <a className="link" href={'mailto:'+supportEmail}>{supportEmail}</a> instead.</> : 'Please try again later.'}</p>}
        {(form.errors.recaptcha_token || captchaError) && <p role="alert" className="pm-error">{form.errors.recaptcha_token || captchaError}</p>}
        <p>We’ll email you a verification link. Confirm it to send your message to support.</p>
        <div><button className="btn" type="submit" disabled={!ready || form.processing}>{form.processing ? 'Sending…' : copy.submitLabel}</button></div>
    </form>;
}
