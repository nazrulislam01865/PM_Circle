import { useState, useRef } from 'react';
import { Link, router } from '@inertiajs/react';
import { applicationUrl } from '@/lib/application-url';
import { requestKey } from '@/lib/request-key';
import type { Plan } from './PlanCard';

export type ChangeSummary = { checkout_ready: boolean; prepaid_through: string|null; cancel_term_id: number|null; cancel_at_term_end: boolean; scheduled_start: string|null };
type Reply = {code?:string;status?:string;order_id?:string;checkout_url?:string;amount_minor?:number;currency?:string};
async function confirmChange(path: string, payload: object): Promise<Reply> {
    const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
    const response = await fetch(applicationUrl(path), {method:'POST',credentials:'same-origin',headers:{Accept:'application/json','Content-Type':'application/json','X-Requested-With':'XMLHttpRequest','X-CSRF-TOKEN':csrf},body:JSON.stringify(payload)});
    if (!response.ok) throw new Error(response.status === 419 ? 'Your session expired. Sign in again.' : response.status === 409 || response.status === 404 ? 'This selection changed. Refresh Plan & usage to review the current options.' : response.status === 503 ? 'Checkout is not available. No change to your current access.' : 'This request could not be confirmed. Check Billing before retrying.');
    return await response.json() as Reply;
}

export function ConfirmPurchase({price}: {price:Plan['prices'][number]}) {
    const [confirmed,setConfirmed] = useState(false), [busy,setBusy] = useState(false), [message,setMessage] = useState('');
    const submitting = useRef(false);
    const key = useRef<string|null>(null);
    const submit = async () => {
        if (!confirmed || !price.id || submitting.current) return;
        submitting.current = true; setBusy(true); setMessage('');
        try {
            key.current ??= requestKey();
            const reply = await confirmChange('/billing/membership-checkout', {plan_price_id:price.id,client_request_key:key.current});
            if (!reply.order_id || reply.amount_minor !== price.amount_minor || reply.currency !== price.currency) throw new Error('Check Billing for the recorded order before trying again.');
            if (reply.checkout_url && reply.status === 'pending') {
                const target = new URL(reply.checkout_url); // backend checks the configured merchant allowlist.
                if (target.protocol === 'https:' && !target.username && !target.password) { window.location.assign(target.href); return; }
            }
            router.visit(applicationUrl('/membership?view=checkout-result&order='+encodeURIComponent(reply.order_id)));
        } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not confirm checkout. Check Billing before retrying.'); }
        finally { submitting.current = false; setBusy(false); }
    };
    return <div className="pm-membership-confirm"><label><input type="checkbox" checked={confirmed} disabled={busy} onChange={event=>setConfirmed(event.target.checked)}/> I have reviewed the plan, price, duration and start date.</label>
        <button className="btn" type="button" disabled={!confirmed || busy} onClick={submit}>{busy?'Opening checkout…':'Continue to secure payment'}</button>
        {message && <p role="alert">{message}</p>}</div>;
}
export function TermEndAction({changes, endDate}: {changes:ChangeSummary;endDate:string}) {
    const [open,setOpen] = useState(false), [busy,setBusy] = useState(false), [message,setMessage] = useState(''), [done,setDone] = useState(false);
    const submitting = useRef(false);
    const confirm = async () => {
        if (!changes.cancel_term_id || submitting.current || !open) return;
        submitting.current=true; setBusy(true); setMessage('');
        try { const reply=await confirmChange('/billing/membership-term-end',{term_id:changes.cancel_term_id,confirmed:true});
            if(reply.status!=='cancel_at_term_end') throw new Error('Could not confirm the term change.');
            setDone(true); setOpen(false); router.reload({only:['plan','planChanges']});
        } catch(error) {setMessage(error instanceof Error ? error.message : 'Could not confirm. Please refresh.');}
        finally {submitting.current=false;setBusy(false);}
    };
    if(!changes.cancel_term_id) return null;
    if(changes.cancel_at_term_end || done) return <p role="status">Paid access is set to end on {endDate}. Your prepaid time is preserved.</p>;
    return <div>{!open?<button type="button" className="btn outline pm-member-term-end-trigger" onClick={()=>setOpen(true)}>Downgrade to Free at term end</button>:<><p>Your prepaid access continues through {endDate}. After it ends you return to Free unless another eligible term applies. No refund or automatic charge is made.</p>
        <div className="pm-launch-actions"><button type="button" className="btn outline" disabled={busy} onClick={()=>setOpen(false)}>Keep current plan</button><button type="button" className="btn" disabled={busy} onClick={confirm}>{busy?'Saving…':'Confirm return at term end'}</button></div></>}
        {message && <p role="alert">{message}</p>}</div>;
}
export function ChangePlanLink({paid}: {paid:boolean}) {
    return <Link className="au-link" href={applicationUrl('/membership?view=plans')}>{paid?'Upgrade, downgrade or renew':'Compare and upgrade plans'}</Link>;
}
