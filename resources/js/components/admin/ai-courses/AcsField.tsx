import type {
    FormEventHandler,
    InputHTMLAttributes,
    ReactNode,
    SelectHTMLAttributes,
    TextareaHTMLAttributes,
} from 'react';
import { RichField } from '@/components/admin/learning/RichField';
import type { AcsOption } from '@/types/ai-courses';
import { acsClass } from './AcsPrimitives';

/** Prototype `form.stack.ac-form`. */
export function AcsForm({
    onSubmit,
    children,
    className,
    id,
}: {
    onSubmit: FormEventHandler<HTMLFormElement>;
    children: ReactNode;
    className?: string;
    id?: string;
}) {
    return (
        <form
            id={id}
            className={acsClass('pm-acs-stack pm-acs-form', className)}
            onSubmit={onSubmit}
        >
            {children}
        </form>
    );
}

/** Prototype `.adm-fields`: two columns, one below 520px. */
export function AcsFields({ children }: { children: ReactNode }) {
    return <div className="pm-acs-fields">{children}</div>;
}

/** Prototype `text(name,label,val,max)`: `label > text + input`. */
export function AcsInput({
    label,
    ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode }) {
    return (
        <label>
            {label}
            <input {...input} />
        </label>
    );
}

/** Prototype `area(name,label,val,max)`: `label > text + textarea[rows=3]`. */
export function AcsTextarea({
    label,
    rows = 3,
    ...area
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: ReactNode }) {
    return (
        <label>
            {label}
            <textarea rows={rows} {...area} />
        </label>
    );
}

/** Prototype `label > text + select`. */
export function AcsSelect({
    label,
    options,
    ...select
}: SelectHTMLAttributes<HTMLSelectElement> & {
    label: ReactNode;
    options: AcsOption[];
}) {
    return (
        <label>
            {label}
            <select {...select}>
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        </label>
    );
}

/** Prototype `label.check`: a checkbox or radio followed by its text. */
export function AcsCheck({
    children,
    ...input
}: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode }) {
    return (
        <label className="pm-acs-check">
            <input type="checkbox" {...input} /> {children}
        </label>
    );
}

/** Prototype `fieldset > legend`. */
export function AcsFieldset({
    legend,
    children,
    className,
    hidden,
    disabled,
}: {
    legend: ReactNode;
    children: ReactNode;
    className?: string;
    hidden?: boolean;
    disabled?: boolean;
}) {
    return (
        <fieldset className={className} hidden={hidden} disabled={disabled}>
            <legend>{legend}</legend>
            {children}
        </fieldset>
    );
}

/** Turns plain values into select options, keeping a provided list when the backend sends one. */
export const acsOptions = (
    provided: AcsOption[] | undefined,
    fallback: readonly string[],
): AcsOption[] =>
    provided?.length
        ? provided
        : fallback.map((value) => ({ value, label: value }));

export const acsTiers = ['Free', 'Plus', 'Premium'] as const;
export const acsLevels = ['Foundations', 'Intermediate', 'Advanced'] as const;
export const acsLanguages = ['English', 'Bangla'] as const;
export const acsTones = [
    'Clear and practical',
    'Coach-led',
    'Concise and technical',
] as const;
export const acsVisuals = [
    'Only when useful',
    'Worked example or table',
    'Diagram or process map',
    'Calculation and practice tool',
] as const;

/** `AcsTextarea` for writing learners read: the same field with the rich text toolbar. */
export function AcsRichText({
    name: _name,
    required: _required,
    ...field
}: Parameters<typeof RichField>[0] & { name?: string; required?: boolean }) {
    return <RichField {...field} />;
}
