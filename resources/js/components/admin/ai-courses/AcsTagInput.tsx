import { X } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { AcsOption } from '@/types/ai-courses';

export const acsMaxTags = 12;
const maxLength = 80;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Adds typed or pasted tags: trimmed, without #, distinct (ignoring case) and within the library limit. */
export function acsAddTags(tags: string[], text: string): string[] {
    const next = [...tags];
    for (const part of text.split(/[,\n]/)) {
        const tag = part.trim().replace(/^#+/, '').replace(/\s+/g, ' ').trim();
        if (
            tag &&
            tag.length <= maxLength &&
            next.length < acsMaxTags &&
            !next.some((item) => same(item, tag))
        )
            next.push(tag);
    }
    return next;
}

/** Topic tags as removable chips, with tags already used in the course library offered below. */
export function AcsTagInput({
    label,
    hint,
    value,
    suggestions = [],
    error,
    onChange,
}: {
    label: string;
    hint: string;
    value: string[];
    suggestions?: AcsOption[];
    error?: string;
    onChange: (tags: string[]) => void;
}) {
    const id = useId();
    const input = useRef<HTMLInputElement>(null);
    const [text, setText] = useState('');
    const full = value.length >= acsMaxTags;
    const offers = suggestions
        .map((option) => option.label)
        .filter(
            (tag) =>
                !value.some((item) => same(item, tag)) &&
                tag.toLowerCase().includes(text.trim().toLowerCase()),
        )
        .slice(0, 8);
    const add = (source: string) => {
        onChange(acsAddTags(value, source));
        setText('');
    };
    function keyDown(event: KeyboardEvent<HTMLInputElement>) {
        // Enter confirms a word while typing Bangla with an input method; it is not "add" yet.
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter' || event.key === ',') {
            event.preventDefault();
            if (text.trim()) add(text);
        } else if (event.key === 'Backspace' && !text && value.length)
            onChange(value.slice(0, -1));
    }
    return (
        <div className="pm-acs-tagfield">
            <div className="pm-acs-tagfield-head">
                <label htmlFor={id}>{label}</label>
                <span className="pm-acs-small">
                    {value.length}/{acsMaxTags}
                </span>
            </div>
            <div
                className="pm-acs-tagbox"
                onClick={(event) => {
                    if (event.target === event.currentTarget)
                        input.current?.focus();
                }}
            >
                {value.map((tag) => (
                    <span key={tag} className="pm-acs-chip">
                        {tag}
                        <button
                            type="button"
                            aria-label={`Remove tag ${tag}`}
                            onClick={() => {
                                onChange(value.filter((item) => item !== tag));
                                input.current?.focus();
                            }}
                        >
                            <X size={14} aria-hidden="true" />
                        </button>
                    </span>
                ))}
                <input
                    ref={input}
                    id={id}
                    value={text}
                    disabled={full}
                    maxLength={400}
                    enterKeyHint="done"
                    autoComplete="off"
                    placeholder={
                        full
                            ? 'Tag limit reached'
                            : value.length
                              ? 'Add another tag'
                              : 'e.g. Risk management'
                    }
                    aria-describedby={`${id}-hint`}
                    aria-invalid={!!error || undefined}
                    onChange={(event) =>
                        /[,\n]/.test(event.target.value)
                            ? add(event.target.value)
                            : setText(event.target.value)
                    }
                    onKeyDown={keyDown}
                    onBlur={() => {
                        if (text.trim()) add(text);
                    }}
                />
            </div>
            <p id={`${id}-hint`} className="pm-acs-small">
                {hint}
            </p>
            {!full && offers.length > 0 && (
                <div
                    className="pm-acs-tagoffers"
                    role="group"
                    aria-label="Tags used in other courses"
                >
                    <span className="pm-acs-small">Used before:</span>
                    {offers.map((tag) => (
                        <button
                            key={tag}
                            type="button"
                            className="pm-acs-chip pm-acs-chip--offer"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => add(tag)}
                        >
                            + {tag}
                        </button>
                    ))}
                </div>
            )}
            {error && (
                <small className="pm-acs-field-error" role="alert">
                    {error}
                </small>
            )}
        </div>
    );
}
