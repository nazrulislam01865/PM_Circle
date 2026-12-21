import {useEffect,useRef,type ReactNode} from 'react';
export function GrowthDialog({heading,children,close}:{heading:string;children:ReactNode;close:()=>void}) {
    const ref=useRef<HTMLDialogElement>(null);
    useEffect(()=>{const prev=document.activeElement;const node=ref.current;if(node&&!node.open)node.showModal();return()=>{if(node?.open)node.close();if(prev instanceof HTMLElement && prev.isConnected)prev.focus();};},[]);
    return <dialog ref={ref} className="growth-dialog card modal" aria-label={heading} onCancel={e=>{e.preventDefault();close();}}><div className="between"><h3>{heading}</h3><button className="icon" type="button" onClick={close} aria-label="Close">×</button></div><div className="stack">{children}</div></dialog>;
}
