import type { ReactNode } from 'react';

export function FormField({ label, htmlFor, error, children, hint, labelActions }: { label: string; htmlFor: string; error?: string; hint?: string; children: ReactNode; labelActions?: ReactNode }) {
    return <div className="pm-field">{labelActions ? <div className="pm-field-label-actions"><label htmlFor={htmlFor}>{label}</label>{labelActions}</div> : <label htmlFor={htmlFor}>{label}</label>}{children}{hint && <small id={`${htmlFor}-hint`}>{hint}</small>}{error && <p id={`${htmlFor}-error`} className="pm-error" role="alert">{error}</p>}</div>;
}
