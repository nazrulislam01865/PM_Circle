import type { SVGProps } from 'react';

/** Two clapping hands with motion lines. Lucide has no clapping glyph; this follows its 24px outline style. */
export function ClapIcon({ size = 20, ...props }: SVGProps<SVGSVGElement> & { size?: number }) {
    return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
        <path d="m10.4 12.6-4.1-4.1a1.2 1.2 0 0 0-1.7 1.7l5 5"/>
        <path d="m11.9 10.7-4.3-4.3a1.2 1.2 0 0 0-1.7 1.7l5 5"/>
        <path d="m13.6 9-3.3-3.3a1.2 1.2 0 0 0-1.7 1.7l4 4"/>
        <path d="m4.6 10.2-.2-.2a1.2 1.2 0 0 0-1.7 1.7l6.6 6.6a5.6 5.6 0 0 0 7.9 0 5.6 5.6 0 0 0 1.4-5.6l-1.1-4.2a1.2 1.2 0 0 0-2.4.5l.4 2.5-1.9-1.9"/>
        <path d="m13 5.2.5-.5a1.2 1.2 0 0 1 1.7 0l1.9 1.9M18.4 7.2a1.2 1.2 0 0 1 2.3-.2l.9 3.4a5.6 5.6 0 0 1-1.5 5.6"/>
        <path d="M12.5 1.5v1.2M8.7 2l.6 1.1M16.3 2l-.6 1.1"/>
    </svg>;
}
