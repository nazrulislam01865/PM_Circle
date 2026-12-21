import {Head, Link, useForm} from '@inertiajs/react';
import {GrowthLayout} from '@/layouts/pm/GrowthLayout';
import {applicationUrl} from '@/lib/application-url';
type Props={step:1|2|3|4; value:string; topics:string[]};
export default function GrowthProfileSetup(props:Props) {return <Step key={props.step} {...props}/>;}
function Step({step,value,topics}:Props) {
    const form=useForm({step,value:step===3 && !topics.includes(value)?'':value});
    const title=['Tell us about yourself','Your career','What interests you?','Ready to grow'][step-1];
    const workspace=applicationUrl('/dashboard?growth=overview');
    return <GrowthLayout mainClassName="reader"><Head title={title}/><div className="card">
        <div className="between"><small>Optional setup · {step} of 4</small><Link className="link" href={workspace}>Skip for now</Link></div>
        <div className="bar" role="progressbar" aria-label="Optional setup" aria-valuenow={step} aria-valuemin={0} aria-valuemax={4}><i style={{width:step*25+'%'}}/></div>
        <div className="spacer"/><h2>{title}</h2><div className="spacer"/>
        {step===4?<div className="stack"><p>You can update your profile anytime. Start with a challenge or explore your community.</p><Link className="btn" href={workspace}>Open My Growth</Link></div>:
        <form className="stack" onSubmit={e=>{e.preventDefault();form.patch(applicationUrl('/settings/profile/setup'));}}>
        {step===3?<label>Primary interest<select value={form.data.value} onChange={e=>form.setData('value',e.target.value)}><option value="">Choose an interest (optional)</option>{topics.map(s=><option key={s}>{s}</option>)}</select></label>:
        <label>{step===1?'Name':'Professional headline'}<input required={step===1} maxLength={step===1?255:180} value={form.data.value} onChange={e=>form.setData('value',e.target.value)}/></label>}
        {form.errors.value&&<p role="alert">{form.errors.value}</p>}<button type="submit" className="btn" disabled={form.processing}>{form.processing?'Saving…':'Continue'}</button></form>}
    </div></GrowthLayout>;
}
