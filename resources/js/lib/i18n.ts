import { createElement, Fragment, type ReactNode } from 'react';

/** Set by resources/js/i18n/bn.ts, which the page loads before the application when the reader chose Bangla. */
declare global {
    var __pmDictionary: { language: string; texts: Record<string, string> } | undefined;
}

export type Language = 'en' | 'bn';
/** The language this page was loaded in. Changing it reloads the page. */
export const loadedLanguage = (): Language => (globalThis.__pmDictionary?.language as Language) ?? 'en';

/** Month names, day names and digits in the page's language. */
export const dateLocale = (english?: string): string | undefined => (loadedLanguage() === 'bn' ? 'bn-BD' : english);

/** Bangla digits. Digits inside {placeholders} and joined to Latin letters, as in A4 or 2FA, stay as written. */
const digits = (text: string) => text.replace(/\{\w+\}|(?<![A-Za-z\d])\d+(?![A-Za-z\d])/g, (run) => (run.startsWith('{') ? run : run.replace(/\d/g, (digit) => String.fromCharCode(0x09e6 + Number(digit)))));

/**
 * A number shown on its own, such as a count, a day or a price. Long digit runs are phone numbers or references
 * that readers may need to copy, so they are left alone.
 */
export function num<T>(value: T): T {
    if (loadedLanguage() !== 'bn' || (typeof value !== 'number' && typeof value !== 'string')) return value;
    const text = date(String(value));
    if (text !== String(value)) return text as T;
    return /^[\d\s.,:%+\-–/()×৳$]*\d[\d\s.,:%+\-–/()×৳$]*$/.test(text) && !/\d{7}/.test(text) ? (digits(text) as T) : value;
}

const normalize = (text: string) => text.replace(/\s+/gu, ' ').trim();
/** Missing text is shown in English. Spaces around the text are kept. */
function find(text: string): string {
    const texts = globalThis.__pmDictionary?.texts;
    if (!texts) return text;
    const key = normalize(text);
    if (!Object.hasOwn(texts, key)) return text;
    return (/^\s/.test(text) ? ' ' : '') + digits(texts[key]) + (/\s$/.test(text) ? ' ' : '');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The server sends some dates as ready-made English, such as "Dec 24" or "24 Dec 2026". */
function date(text: string): string {
    if (loadedLanguage() !== 'bn') return text;
    const parts = /^(?:([A-Z][a-z]{2}) (\d{1,2})|(\d{1,2}) ([A-Z][a-z]{2}))(,? \d{4})?$/.exec(text);
    const month = MONTHS.indexOf(parts?.[1] ?? parts?.[4] ?? '');
    if (!parts || month < 0) return text;
    const year = parts[5]?.match(/\d{4}/)?.[0];
    return new Intl.DateTimeFormat('bn-BD', { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined }).format(new Date(Number(year ?? 2000), month, Number(parts[2] ?? parts[3])));
}

/** Calls to these are added by scripts/i18n/transform.mjs while building. */
export function tr(text: string, values?: unknown[]): string {
    const found = find(text);
    return values ? found.replace(/\{(\d+)\}/g, (_, index: string) => String(num(values[Number(index)]))) : found;
}

/** Text that comes from a variable: translated when it is known, returned unchanged when it is not. */
export function trd<T>(value: T): T {
    return typeof value === 'string' ? (date(find(value)) as T) : value;
}

/** A sentence with values or elements inside it. */
export function trx(text: string, values: ReactNode[]): ReactNode {
    const parts = find(text).split(/\{(\d+)\}/).map((part, i) => (i % 2 ? num(values[Number(part)]) : part));
    const shown = parts.filter((part) => part !== null && part !== undefined && typeof part !== 'boolean');
    if (shown.every((part) => typeof part === 'string' || typeof part === 'number')) return shown.join('');
    return createElement(Fragment, null, ...parts);
}
