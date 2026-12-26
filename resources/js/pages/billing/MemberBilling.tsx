import { ConfirmPurchase, type ChangeSummary } from '@/components/billing/MemberPlanActions';
import { useState } from 'react';
import type { Plan } from '@/components/billing/PlanCard';
import { AppLink, LaunchCard, LaunchPage, billingPath, catalogMoney as money, plansPath } from '@/components/billing/LaunchPanels';

type Order = {uuid:string; product_type:string; amount_minor:number; currency:string; status:string; created_at:string};
type Props =
    | {view:'checkout';selectedPlan:Plan|null;selectedMonths:number;checkoutConfigured:boolean;guest?:boolean;planChanges?:ChangeSummary|null}
    | {view:'checkout-result';order:Order|null}
    | {view:'billing';currentPlan:{name:string;source:string;ends_at:string|null;status:string};orders:Order[];page:number;hasMore:boolean};

const labels:Record<string,[string,string,string]>={
    paid:['Paid','ok','Payment has been confirmed.'],
    pending:['Pending','warn','Payment has not yet been confirmed.'],
    failed:['Failed','fail','This order was not completed.'],
    cancelled:['Cancelled','neutral','This order has been cancelled.'],
    expired:['Expired','neutral','This payment session has expired.'],
    refunded:['Refunded','neutral','A refund has been recorded.'],
    reversed:['Reversed','neutral','This payment has been reversed.'],
    initiation_unknown:['Awaiting confirmation','warn','The payment could not yet be confirmed. Check your billing history before starting another order.'],
    fulfillment_review:['Under review','warn','The order is awaiting fulfillment review.'],
    manual_review:['Under review','warn','Support is reviewing this order.'],
    reversal_review:['Under review','warn','A reversal is being reviewed.'],
};
const orderState=(key:string)=>Object.prototype.hasOwnProperty.call(labels,key)?labels[key]:[key.replaceAll('_',' ')||'Unconfirmed','neutral','Check billing or contact support for more information.'];
const date=(s:string)=>{const iso=s.replace(' ','T').replace(/([+-]\d{2})$/,'$1:00');const d=new Date(/Z$|[+-]\d{2}:?\d{2}$/.test(iso)?iso:iso+'Z');return Number.isFinite(d.valueOf())?new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:'Asia/Dhaka'}).format(d):s;};
const product=(type:string)=>type==='membership'?'Membership':type==='ai_credit'?'AI credits':'Payment order';
const resultHref=(uuid:string)=>'/membership?view=checkout-result&order='+encodeURIComponent(uuid);
function Review({selectedPlan:plan,selectedMonths,checkoutConfigured,guest=false,planChanges}:Extract<Props,{view:'checkout'}>){
    const [chosen,setChosen]=useState(selectedMonths);
    const term=plan?.prices.find(p=>p.months===chosen)??plan?.prices[0];
    const compare=guest?'/pricing':'/membership';
    if(!plan||!term)return <LaunchPage title="No checkout found" subtitle="That membership option is not available in the current catalog."><AppLink href={compare} variant="btn">Compare plans</AppLink></LaunchPage>;
    const payable = !guest && checkoutConfigured && !!term.id && term.amount_minor > 0;
    return <LaunchPage back={<AppLink href={compare}>Back to plan comparison</AppLink>} title={plan.name+(payable?' · Review plan change':' checkout preview')} subtitle="See the steps before payment. No payment details are requested.">
        <p className="notice pm-launch-notice">{payable?'Review your selection before starting checkout. Your access changes only after verified payment.':'Review only. No payment details are requested and no order is created on this page.'}</p>
        <div className="pm-launch-columns"><LaunchCard title="Review your selection">
            <dl className="pm-launch-summary"><div><dt>Plan</dt><dd>{plan.name}</dd></div><div><dt>Catalog price</dt><dd>{money(term.amount_minor,term.currency)}</dd></div><div><dt>Amount charged now</dt><dd>None</dd></div><div><dt>Term</dt><dd>{term.months} {term.months===1?'month':'months'}</dd></div><div><dt>Renewal</dt><dd>No automatic renewal</dd></div>{payable&&<div><dt>Expected start</dt><dd>{planChanges?.scheduled_start ? date(planChanges.scheduled_start)+' (after existing access)' : 'After verified payment'}</dd></div>}</dl>
        </LaunchCard><LaunchCard title="Payment and access">
            <p>{payable?'This is a prepaid term. A renewal or change starts after existing prepaid access; no days are forfeited or prorated.':guest?'Sign in to review your own membership options. No order is created here.':'Paid checkout is not configured. Reviewing a plan does not change your access.'}</p>
            {plan.prices.length>1&&<label className="pm-launch-field" htmlFor="pm-launch-term">Compare a different term<select id="pm-launch-term" value={term.months} onChange={e=>setChosen(Number(e.target.value))}>{plan.prices.map(p=><option key={p.months} value={p.months}>{p.months} {p.months===1?'month':'months'}</option>)}</select></label>}
            {payable&&<ConfirmPurchase key={term.id} price={term}/>}
            <div className="pm-launch-actions"><AppLink href={guest?'/login':billingPath} variant="btn outline">{guest?'Sign in to view billing':'View billing'}</AppLink><AppLink href={guest?'/help-center':'/help-center/contact'}>Contact support</AppLink></div>
            <p className="small"><AppLink href="/terms">Terms</AppLink> · <AppLink href="/refund-policy">Refunds &amp; cancellations</AppLink> · <AppLink href="/privacy">Privacy</AppLink></p>
        </LaunchCard></div>
    </LaunchPage>;
}
export default function MemberBilling(p:Props){
    if(p.view==='checkout')return <Review key={p.selectedPlan?.code??'missing'} {...p}/>;
    if(p.view==='checkout-result'){
        const order=p.order;if(!order)return <LaunchPage title="No checkout found" subtitle="This order is not available in your billing history."><AppLink href={billingPath} variant="btn">View billing</AppLink></LaunchPage>;
        const [label,tone,detail]=orderState(order.status);
        return <LaunchPage reader title="Checkout status" subtitle={product(order.product_type)+' · '+order.uuid}>
            <p className="notice pm-launch-notice">This is the recorded status for your order. It is not a payment receipt.</p>
            <div role="status" className={'pm-launch-status pm-launch-'+tone}><strong>{label}</strong><p>{detail}</p></div>
            <p>{money(order.amount_minor,order.currency)} · {date(order.created_at)}</p><div className="pm-launch-actions"><AppLink href={billingPath} variant="btn outline">View billing</AppLink><AppLink href="/help-center/contact">Get help</AppLink></div>
        </LaunchPage>;
    }
    return <LaunchPage title="Billing & plan management" subtitle="Manage your membership and review your checkout history.">
        <p className="notice pm-launch-notice">See your current access and the status of orders recorded on your account.</p>
        <div className="pm-launch-columns"><LaunchCard title="Current plan"><h3>{p.currentPlan.name}</h3>
            <p>{p.currentPlan.source==='complimentary'?'Complimentary access.':p.currentPlan.source==='subscription'?'Paid membership.':'Free membership.'}{p.currentPlan.ends_at?' This term ends on '+date(p.currentPlan.ends_at)+'.':''}</p>
            <div className="pm-launch-actions"><AppLink href={plansPath} variant="btn outline">Compare or change plans</AppLink><AppLink href="/membership?view=usage">Plan &amp; usage</AppLink></div>
            <p><AppLink href="/refund-policy">Refunds &amp; cancellations</AppLink></p>
        </LaunchCard><LaunchCard title="Checkout history">
            {p.orders.length?<ul className="pm-launch-history">{p.orders.map(o=>{const [label,tone]=orderState(o.status);return <li key={o.uuid}><AppLink href={resultHref(o.uuid)}>{o.uuid}</AppLink><span>{product(o.product_type)} · {money(o.amount_minor,o.currency)}</span><strong className={'pm-launch-'+tone}>{label}</strong></li>})}</ul>:<p>No payment orders on this page.</p>}
            {(p.page>1||p.hasMore)&&<nav className="pm-launch-actions" aria-label="Checkout history pages">{p.page>1&&<AppLink href={billingPath+'&page='+(p.page-1)}>Previous</AppLink>}<span>Page {p.page}</span>{p.hasMore&&<AppLink href={billingPath+'&page='+(p.page+1)}>Next</AppLink>}</nav>}
            <AppLink href={plansPath}>Compare plans</AppLink>
        </LaunchCard></div>
    </LaunchPage>;
}
