import type { MouseEvent } from 'react';
import { splitEmploymentPeriod, joinEmploymentPeriod, resumeMonthValue, isCurrentResumePeriod } from './resumeEmploymentPeriod';

/** The existing period string remains the source of truth, including imported year-only dates. */
export function ResumePeriodField({ id, value, onChange, disabled, education, error }: { id:string; value:string; onChange:(value:string)=>void; disabled:boolean; education:boolean; error?:string }) {
    const [from,to] = splitEmploymentPeriod(value);
    const current = isCurrentResumePeriod(to);
    const start = resumeMonthValue(from);
    const end = current?'':resumeMonthValue(to);
    const canonicalFrom = resumeMonthValue(from)||from;
    const canonicalTo = current?'Present':resumeMonthValue(to)||to;
    const showPicker = (event:MouseEvent<HTMLInputElement>)=>{try{event.currentTarget.showPicker?.();}catch{/* Native fallback. */}};
    const reversed = Boolean(start && end && end < start);
    return <div className="pm-resume-period-field" role="group" aria-label={education?'Study period':'Employment period'}>
        <div className="pm-resume-period-dates">
            <div className="pm-resume-period-date"><label htmlFor={id}>Start month</label><input id={id} type="month" className="pm-input" value={start} max={end||undefined} disabled={disabled} aria-invalid={!!error||reversed} aria-describedby={from&&!start?`${id}-start-import`:undefined} onClick={showPicker} onChange={e=>{const next=e.target.value;if(next&&!resumeMonthValue(next))return;if(next&&end&&next>end)return;onChange(joinEmploymentPeriod(next,canonicalTo));}}/>{from&&!start&&<small id={`${id}-start-import`}>Imported: {from}</small>}</div>
            <div className="pm-resume-period-date"><label htmlFor={`${id}-end`}>End month</label><input id={`${id}-end`} type="month" className="pm-input" value={end} min={start||undefined} disabled={disabled||current} aria-invalid={!!error||reversed} aria-describedby={to&&!current&&!end?`${id}-end-import`:undefined} onClick={showPicker} onChange={e=>{const next=e.target.value;if(next&&!resumeMonthValue(next))return;if(next&&start&&next<start)return;onChange(joinEmploymentPeriod(canonicalFrom,next));}}/>{to&&!current&&!end&&<small id={`${id}-end-import`}>Imported: {to}</small>}</div>
        </div>
        <label className="pm-resume-current-period"><input type="checkbox" checked={current} disabled={disabled} onChange={e=>onChange(joinEmploymentPeriod(canonicalFrom,e.target.checked?'Present':''))}/><span>{education?'Currently studying':'Currently working here'}</span></label>
        {reversed&&<p role="alert" className="pm-error">End month must not precede start month.</p>}
    </div>;
}
