import { PublicPageCover } from '@/components/pm/PublicPageCover';
import { applicationUrl } from '@/lib/application-url';
import { ImageUploadField } from '@/components/pm/ImageUploadField';
import { requestKey as newRequestKey } from '@/lib/request-key';
import { Link, useForm } from '@inertiajs/react';
import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { useRef, useState } from 'react';
import { LaunchCard, LaunchPage, SupportQuestions } from '@/components/billing/LaunchPanels';
import { FormField } from '@/components/pm/FormField';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { ProgressBar } from '@/components/pm/ProgressBar';
import { ArrowLeft } from 'lucide-react';
export default function ContactSupport({topics,copy}:{topics:string[];copy:Pick<typeof import('@/data/public-support.json'), 'complaints' | 'questions' | 'memberForm' | 'helpContact'>}) {
    const [submissionKey] = useState(() => newRequestKey());
    // A "Report an issue" link arrives with the topic and subject filled in.
    const query = new URL(usePage().url, 'https://pmwaypoint.local').searchParams;
    const topic = query.get('topic') ?? '';
    const form=useForm({topic:topics.includes(topic)?topic:topics[0]??'',subject:(query.get('subject')??'').slice(0,100),details:'',screenshot:null as File|null,submission_key:submissionKey});
    const sending=useRef(false);
    return <LaunchPage policy title={copy.complaints.title} subtitle={copy.complaints.description}><PublicPageCover image={copy.complaints.image} alt={copy.complaints.imageAlt}/><p className="notice pm-launch-notice">{copy.complaints.notice}</p><div className="pm-launch-columns"><SupportQuestions copy={copy.questions}/><LaunchCard title={copy.complaints.formTitle}><form className="stack pm-launch-form pm-member-support-form" onSubmit={e=>{e.preventDefault();if(sending.current)return;sending.current=true;form.post(applicationUrl('/help-center/requests'),{forceFormData:true,onFinish:()=>{sending.current=false;}});}}>
        <FormField label={copy.memberForm.topic} htmlFor="topic" error={form.errors.topic}><PMDropdown id="topic" invalid={Boolean(form.errors.topic)} aria-describedby={form.errors.topic ? "topic-error" : undefined} value={form.data.topic} onValueChange={v=>form.setData('topic',v)} options={topics.map(t=>({value:t,label:t}))} placeholder={copy.memberForm.topicPlaceholder} required/></FormField>
        <FormField label={copy.memberForm.subject} htmlFor="subject" error={form.errors.subject}><input id="subject" aria-invalid={Boolean(form.errors.subject)} aria-describedby={form.errors.subject ? "subject-error" : undefined} required maxLength={100} value={form.data.subject} onChange={e=>form.setData('subject',e.target.value)}/></FormField>
        <FormField label={copy.memberForm.details} htmlFor="details" error={form.errors.details}><textarea id="details" aria-invalid={Boolean(form.errors.details)} aria-describedby={form.errors.details ? "details-error" : undefined} className="pm-textarea" rows={5} required maxLength={5000} value={form.data.details} onChange={e=>form.setData('details',e.target.value)}/></FormField>
        <ImageUploadField id="screenshot" label={copy.memberForm.screenshot} file={form.data.screenshot}
            removeExisting={false} onChange={file => form.setData('screenshot', file)} disabled={form.processing}
            error={form.errors.screenshot} buttonClass="btn outline" selectLabel={form.data.screenshot ? 'Replace screenshot' : 'Choose screenshot'}
            hint="Optional. One JPG, PNG or WebP, up to 5 MB. Remove passwords, payment details and other sensitive information."/>
        {form.errors.submission_key&&<p className="pm-error" role="alert">{form.errors.submission_key}</p>}{form.progress&&<ProgressBar label="Upload progress" value={form.progress.percentage??0}/>}
        <div><button type="submit" className="btn" disabled={form.processing}>{form.processing?'Submitting…':copy.memberForm.submit}</button></div>
    </form></LaunchCard></div><div className="pm-launch-actions"><Link className="link" href={applicationUrl("/help-center/guides")}><ArrowLeft aria-hidden="true"/> {copy.complaints.helpLabel}</Link><Link className="link" href={applicationUrl("/help-center/requests")}>{copy.helpContact.requestsLabel}</Link><Link className="link" href={applicationUrl("/terms?view=policies")}>{copy.complaints.policyLabel}</Link></div></LaunchPage>;
}
