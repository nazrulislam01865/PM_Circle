import type { ReactNode } from 'react';
import { LessonFormatField } from './LessonFormatField';

type Props = {
    label: ReactNode;
    value: string | null | undefined;
    /** Same shape as a textarea change, so a field can swap between the two. */
    onChange: (event: { target: { value: string } }) => void;
    maxLength?: number;
    rows?: number;
    disabled?: boolean;
    required?: boolean;
    className?: string;
    error?: string;
    errorKey?: string;
    children?: ReactNode;
};

/** A short writing box with bold, italic, underline, lists and links. */
export function RichField({ required: _required, value, onChange, maxLength = 10000, rows = 3, ...field }: Props) {
    return (
        <LessonFormatField
            compact
            {...field}
            value={value ?? ''}
            rows={rows}
            maxLength={maxLength}
            onChange={(next) => onChange({ target: { value: next } })}
        />
    );
}
