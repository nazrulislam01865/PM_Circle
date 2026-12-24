import { useState, type ComponentProps } from 'react';

/** A textarea that always shows how much of its limit is used, so a long paste is never cut without a sign. */
export function LimitedTextarea({ maxLength, defaultValue = '', onChange, ...props }: ComponentProps<'textarea'> & { maxLength: number }) {
    const [length, setLength] = useState(String(defaultValue).length);
    return <>
        <textarea {...props} maxLength={maxLength} defaultValue={defaultValue} onChange={event => { setLength(event.target.value.length); onChange?.(event); }}/>
        <small className={`pm-char-count${length >= maxLength ? ' is-full' : ''}`} aria-live="polite">{length >= maxLength ? 'Limit reached · ' : ''}{length.toLocaleString()} / {maxLength.toLocaleString()}</small>
    </>;
}
