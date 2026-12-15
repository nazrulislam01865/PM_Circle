import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/** Compact, keyboard-accessible action for the résumé workspace. */
export function ResumeIconButton({ label, children, className = '', ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label' | 'title'> & { label: string; children: ReactNode }) {
    return <Tooltip>
        <TooltipTrigger asChild>
            <button {...props} type="button" className={`pm-button pm-button-outline pm-resume-icon-button ${className}`.trim()} aria-label={label} title={props.disabled ? label : undefined}>{children}</button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
    </Tooltip>;
}
