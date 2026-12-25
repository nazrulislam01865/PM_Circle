import { Sparkles, WandSparkles } from 'lucide-react';

/** Identical inline placement and appearance for every AI-assisted résumé field. */
export function ResumeRewriteActions({ label, disabled, onRewrite, onTailor }: { label:string; disabled:boolean; onRewrite:()=>void; onTailor?:()=>void }) {
    const hint = disabled ? 'Write something in this field first' : undefined;
    return <div className="pm-resume-field-ai-actions" title={hint}>
        <button type="button" className="pm-resume-suggest pm-resume-ai-rewrite-action" aria-label={`Rewrite with AI for ${label}`} disabled={disabled} onClick={onRewrite}><Sparkles aria-hidden="true"/> Rewrite with AI</button>
        {onTailor&&<button type="button" className="pm-resume-suggest pm-resume-ai-tailor-action" disabled={disabled} onClick={onTailor}><WandSparkles aria-hidden="true"/> Tailor to job description</button>}
    </div>;
}
