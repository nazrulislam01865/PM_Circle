import { useEffect, useId, useRef } from 'react';
import { GrowthMobileIcon } from '@/components/pm/GrowthMobileIcon';
import { useExploreMenu } from '@/components/pm/explore-menu';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { applicationUrl } from '@/lib/application-url';
import '@/../css/pm-prototype-guest-menu.css';

/** Native modal preserves keyboard containment; restore the actual invoker even when opened from the hero. */
export function PublicExploreDialog({id, member=false, visible, opener, onClose}:{id?:string;member?:boolean;visible?:(href:string)=>boolean;opener?:HTMLElement|null;onClose:()=>void}) {
    const ref = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const {available} = usePageVisibility();
    const {banner, entries} = useExploreMenu(member);
    const Link = usePrimaryNavigationLink();
    useEffect(() => {
        const el=ref.current;
        if (!el) return;
        const trigger=opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
        el.showModal();
        return () => {
            if (el.open) el.close();
            if (trigger?.isConnected) trigger.focus({preventScroll:true});
        };
    },[opener]);
    const cards=entries.filter(i=>available(i.href) && (i.key!=='help'||available('/help-center')) && (i.key!=='milestones'||available('/dashboard/features/achievements')) && (!visible||visible(i.href)));
    const extras=[{href:'/simulators',label:banner.examLabel},{href:'/events',label:banner.eventsLabel}].filter(i=>available(i.href)&&(!visible||visible(i.href)));
    return <dialog ref={ref} id={id} className="pm-prototype-guest-dialog" aria-labelledby={titleId}
        onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{
            if(e.target!==e.currentTarget) return;
            const r=e.currentTarget.getBoundingClientRect();
            if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) onClose();
        }}>
        <section className="pm-prototype-guest-modal"><div className="pm-prototype-guest-modal-head">
            <h2 id={titleId}>{banner.title}</h2>
            <button type="button" aria-label={banner.closeLabel} onClick={onClose}><GrowthMobileIcon name="close"/></button></div>
            <div className="pm-prototype-guest-grid">{cards.map(({key,href,glyph,title,description,iconImage})=><Link key={key} href={applicationUrl(href)} onClick={onClose}>
                {iconImage?<img src={iconImage} width={20} height={20} alt="" className="pm-explore-upload-icon"/>:<GrowthMobileIcon name={glyph}/>}<div><b>{title}</b><p>{description}</p></div>
            </Link>)}</div>
            {extras.length>0 && <div className="pm-public-explore-extra"><h3>{banner.extraTitle}</h3>{extras.map(x=><Link key={x.href} href={applicationUrl(x.href)} onClick={onClose}>{x.label}<span aria-hidden="true">→</span></Link>)}</div>}
        </section>
    </dialog>;
}
