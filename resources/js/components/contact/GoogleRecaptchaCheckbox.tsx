import { useEffect, useRef, useState } from 'react';

type RecaptchaAPI = {
    render: (container: HTMLElement, options: {
        sitekey: string; size: 'normal'|'compact'; callback: (token:string)=>void;
        'expired-callback': ()=>void; 'error-callback': ()=>void;
    }) => number;
    reset: (id: number) => void;
};
declare global {
    interface Window { grecaptcha?: RecaptchaAPI; pmWaypointContactCaptchaReady?: ()=>void; }
}
let pending: Promise<RecaptchaAPI> | undefined;
function loadApi() {
    if (window.grecaptcha?.render) return Promise.resolve(window.grecaptcha);
    if (pending) return pending;
    pending = new Promise<RecaptchaAPI>((resolve, reject) => {
        const script = document.createElement('script');
        const fail = () => {
            window.clearTimeout(timer);
            window.pmWaypointContactCaptchaReady = undefined;
            script.remove(); pending = undefined;
            reject(new Error('Verification could not load.'));
        };
        const timer = window.setTimeout(fail, 12000);
        window.pmWaypointContactCaptchaReady = () => {
            if (!window.grecaptcha?.render) { fail(); return; }
            window.clearTimeout(timer);
            window.pmWaypointContactCaptchaReady = undefined;
            resolve(window.grecaptcha);
        };
        script.src='https://www.google.com/recaptcha/api.js?onload=pmWaypointContactCaptchaReady&render=explicit';
        script.async=true; script.defer=true; script.onerror=fail;
        document.head.appendChild(script);
    });
    return pending;
}

export function GoogleRecaptchaCheckbox({siteKey,onVerify,onError,resetKey}:{
    siteKey:string; onVerify:(token:string)=>void; onError:(message:string)=>void; resetKey:number
}) {
    const host = useRef<HTMLDivElement>(null);
    const callbacks = useRef({onVerify,onError});
    callbacks.current={onVerify,onError};
    const [state,setState]=useState<'loading'|'ready'|'failed'>('loading');
    const [attempt,setAttempt]=useState(0);
    useEffect(()=>{
        let active=true;
        let id:number|undefined;
        let api:RecaptchaAPI|undefined;
        const container = host.current;
        if (!container) return;
        const mount = document.createElement('div');
        container.replaceChildren(mount);
        callbacks.current.onVerify('');
        setState('loading');
        const fail=()=>{if(active){callbacks.current.onVerify('');setState('failed');}};
        loadApi().then(loaded=>{
            if(!active) return;
            api=loaded;
            id=api.render(mount,{
                sitekey:siteKey, size:container.clientWidth<304?'compact':'normal',
                callback: token=>{if(active){callbacks.current.onVerify(token);callbacks.current.onError('');}},
                'expired-callback':()=>{if(active){callbacks.current.onVerify('');callbacks.current.onError('Verification expired. Please complete it again.');}},
                'error-callback':fail,
            });
            setState(s=>s==='failed'?s:'ready');
        }).catch(fail);
        return ()=>{
            active=false;
            try {if(id!==undefined)api?.reset(id);} catch { /* The provider can already have detached the iframe. */ }
            mount.remove();
        };
    },[siteKey,resetKey,attempt]);
    return <div aria-label="Google reCAPTCHA verification">
        {state==='loading' && <p role="status">Loading verification…</p>}
        <div ref={host} hidden={state==='failed'} />
        {state==='failed' && <><p role="alert">Verification could not load. Check your connection or allow Google reCAPTCHA, then retry.</p>
            <button type="button" className="btn outline" onClick={()=>setAttempt(n=>n+1)}>Retry verification</button></>}
    </div>;
}
