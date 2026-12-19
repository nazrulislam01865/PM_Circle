import { Check, X } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import type { Toggle } from './types';

export function Switch({
    checked,
    onChange,
    label,
    small = false,
    disabled,
}: {
    checked: boolean;
    onChange: (value: boolean) => void;
    label: string;
    small?: boolean;
    disabled?: boolean;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            className={`nl-switch${small ? ' is-small' : ''}`}
            onClick={() => onChange(!checked)}
        >
            <span />
        </button>
    );
}

export function Range({
    label,
    value,
    min,
    max,
    unit,
    onChange,
}: {
    label: string;
    value: number;
    min: number;
    max: number;
    unit: string;
    onChange: (value: number) => void;
}) {
    return (
        <input
            type="range"
            className="nl-range"
            aria-label={label}
            aria-valuetext={`${value}${unit}`}
            min={min}
            max={max}
            value={value}
            style={{
                backgroundSize: `${((value - min) / (max - min)) * 100}% 100%`,
            }}
            onChange={(event) => onChange(Number(event.target.value))}
        />
    );
}

/** Keeps what is being typed; only a value inside the limits reaches the settings. */
export function NumberInput({
    label,
    value,
    min,
    max,
    step = 1,
    onChange,
    prefix,
}: {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    onChange: (value: number) => void;
    prefix?: string;
}) {
    const id = useId();
    const [text, setText] = useState(String(value));
    useEffect(() => {
        setText((current) =>
            Number(current) === value ? current : String(value),
        );
    }, [value]);
    const valid = (raw: string) =>
        raw.trim() !== '' &&
        Number(raw) >= min &&
        Number(raw) <= max &&
        (step !== 1 || Number.isInteger(Number(raw)));
    return (
        <div className="nl-field">
            <label htmlFor={id}>{label}</label>
            <input
                id={id}
                type="number"
                inputMode="decimal"
                className={`nl-input${prefix ? ' nl-mono' : ''}`}
                min={min}
                max={max}
                step={step}
                value={text}
                aria-invalid={!valid(text) || undefined}
                aria-describedby={valid(text) ? undefined : `${id}-hint`}
                onChange={(event) => {
                    setText(event.target.value);
                    if (valid(event.target.value))
                        onChange(Number(event.target.value));
                }}
                onBlur={() => {
                    if (!valid(text)) setText(String(value));
                }}
            />
            {!valid(text) && (
                <p id={`${id}-hint`} className="nl-error">
                    Enter {step === 1 ? 'a whole number' : 'an amount'} from{' '}
                    {min} to {max}.
                </p>
            )}
        </div>
    );
}

export function SelectField({
    label,
    value,
    options,
    onChange,
    overline = false,
    mono = false,
}: {
    label: string;
    value: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
    overline?: boolean;
    mono?: boolean;
}) {
    const id = useId();
    return (
        <div className="nl-field">
            <label
                htmlFor={id}
                className={overline ? 'nl-overline' : undefined}
            >
                {label}
            </label>
            <select
                id={id}
                className={`nl-input nl-select${mono ? ' nl-mono' : ''}`}
                value={value}
                onChange={(event) => onChange(event.target.value)}
            >
                {options.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        </div>
    );
}

/** Click a chip to switch it. Entries added by an administrator can also be removed. */
export function ChipGroup({
    label,
    items,
    builtIn,
    tone,
    onChange,
    minimum = 1,
}: {
    label: string;
    items: Toggle[];
    builtIn: string[];
    tone: 'navy' | 'blue' | 'red';
    onChange: (items: Toggle[]) => void;
    minimum?: number;
}) {
    const active = items.filter((item) => item.active).length;
    return (
        <div className="nl-chips" role="group" aria-label={label}>
            {items.map((item) => {
                const locked = item.active && active <= minimum;
                return (
                    <span key={item.name} className="nl-chip-wrap">
                        <button
                            type="button"
                            aria-pressed={item.active}
                            aria-disabled={locked || undefined}
                            title={
                                locked
                                    ? 'Keep at least one selected'
                                    : undefined
                            }
                            className={`nl-chip is-${tone}${item.active ? ' is-on' : ''}`}
                            onClick={() => {
                                if (!locked)
                                    onChange(
                                        items.map((other) =>
                                            other === item
                                                ? {
                                                      ...item,
                                                      active: !item.active,
                                                  }
                                                : other,
                                        ),
                                    );
                            }}
                        >
                            {tone === 'red' && item.active && (
                                <X size={12} aria-hidden="true" />
                            )}
                            {item.name}
                        </button>
                        {!builtIn.includes(item.name) && !locked && (
                            <button
                                type="button"
                                className="nl-chip-remove"
                                aria-label={`Remove ${item.name}`}
                                onClick={() =>
                                    onChange(
                                        items.filter((other) => other !== item),
                                    )
                                }
                            >
                                <X size={12} aria-hidden="true" />
                            </button>
                        )}
                    </span>
                );
            })}
        </div>
    );
}

export function AddItem({
    label,
    placeholder,
    action,
    items,
    max,
    onAdd,
}: {
    label: string;
    placeholder: string;
    action: string;
    items: Toggle[];
    max: number;
    onAdd: (items: Toggle[]) => void;
}) {
    const [name, setName] = useState('');
    const [error, setError] = useState('');
    const add = () => {
        const value = name.trim();
        if (!value) return setError('Type a name first.');
        if (
            items.some(
                (item) => item.name.toLowerCase() === value.toLowerCase(),
            )
        )
            return setError('That entry already exists.');
        if (items.length >= max)
            return setError(`The list holds up to ${max} entries.`);
        onAdd([...items, { name: value, active: true }]);
        setName('');
        setError('');
    };
    return (
        <div>
            <div className="nl-add">
                <input
                    className="nl-input"
                    aria-label={label}
                    placeholder={placeholder}
                    maxLength={60}
                    value={name}
                    onChange={(event) => {
                        setName(event.target.value);
                        setError('');
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                            event.preventDefault();
                            add();
                        }
                    }}
                />
                <button
                    type="button"
                    className="nl-button is-navy"
                    onClick={add}
                >
                    {action}
                </button>
            </div>
            {error && (
                <p className="nl-error" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}

export function ChoiceCards<T extends string>({
    label,
    value,
    options,
    onChange,
    disabled,
}: {
    label: string;
    value: T;
    options: { value: T; title: string; detail: string }[];
    onChange: (value: T) => void;
    disabled?: boolean;
}) {
    const name = useId();
    return (
        <fieldset className="nl-choice-cards" disabled={disabled}>
            <legend className="sr-only">{label}</legend>
            {options.map((option) => (
                <label
                    key={option.value}
                    className={`nl-choice-card${value === option.value ? ' is-on' : ''}`}
                >
                    <input
                        type="radio"
                        className="sr-only"
                        name={name}
                        checked={value === option.value}
                        onChange={() => onChange(option.value)}
                    />
                    <strong>{option.title}</strong>
                    <span>{option.detail}</span>
                </label>
            ))}
        </fieldset>
    );
}

export function Stepper({
    steps,
    current,
    onSelect,
}: {
    steps: string[];
    current: number;
    onSelect: (step: number) => void;
}) {
    return (
        <ol className="nl-stepper">
            {steps.map((step, index) => {
                const state =
                    index + 1 === current
                        ? 'current'
                        : index + 1 < current
                          ? 'done'
                          : 'next';
                return (
                    <li key={step}>
                        <button
                            type="button"
                            className={`is-${state}`}
                            aria-current={
                                state === 'current' ? 'step' : undefined
                            }
                            onClick={() => onSelect(index + 1)}
                        >
                            <span className="nl-step-dot" aria-hidden="true">
                                {state === 'done' ? (
                                    <Check size={14} />
                                ) : (
                                    index + 1
                                )}
                            </span>
                            <span>{step}</span>
                            {state === 'done' && (
                                <span className="sr-only"> (done)</span>
                            )}
                        </button>
                    </li>
                );
            })}
        </ol>
    );
}

export function Panel({
    children,
    plain = false,
}: {
    children: ReactNode;
    plain?: boolean;
}) {
    return (
        <div className={`nl-panel${plain ? ' is-plain' : ''}`}>{children}</div>
    );
}
