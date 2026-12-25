import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import type { ComponentProps, ReactNode } from 'react';

/** Joins optional class names. */
export const acsClass = (...names: (string | false | null | undefined)[]) =>
    names.filter(Boolean).join(' ');

type Variant = 'primary' | 'outline';

/** Prototype `.btn` (primary, filled) or `.btn.outline`. */
export function AcsButton({
    variant = 'outline',
    active = false,
    className,
    type = 'button',
    children,
    ...rest
}: ComponentProps<'button'> & { variant?: Variant; active?: boolean }) {
    return (
        <button
            type={type}
            className={acsClass(
                'pm-acs-btn',
                variant === 'outline' && 'pm-acs-btn--outline',
                active && 'is-active',
                className,
            )}
            {...rest}
        >
            {children}
        </button>
    );
}

/** Prototype `a.btn` / `a.btn.outline` / `a.link` pointing at an application path. */
export function AcsLink({
    href,
    variant = 'link',
    children,
    className,
}: {
    href: string;
    variant?: Variant | 'link';
    children: ReactNode;
    className?: string;
}) {
    const style =
        variant === 'link'
            ? 'pm-acs-link'
            : acsClass(
                  'pm-acs-btn',
                  variant === 'outline' && 'pm-acs-btn--outline',
              );
    return (
        <Link
            href={applicationUrl(href)}
            className={acsClass(style, className)}
        >
            {children}
        </Link>
    );
}

/** Prototype `.tag`: violet by default, `green` or `ink`. */
export function AcsTag({
    tone,
    children,
}: {
    tone?: 'green' | 'ink';
    children: ReactNode;
}) {
    return (
        <span className={acsClass('pm-acs-tag', tone && `pm-acs-tag--${tone}`)}>
            {children}
        </span>
    );
}

/** Prototype `card(t, html)`: `section.card.adm-card > h2 + body`. */
export function AcsCard({
    title,
    children,
    className,
    as: Tag = 'section',
}: {
    title?: ReactNode;
    children?: ReactNode;
    className?: string;
    as?: 'section' | 'article';
}) {
    return (
        <Tag className={acsClass('pm-acs-card', className)}>
            {title !== undefined && <h2>{title}</h2>}
            {children}
        </Tag>
    );
}

/** Prototype `div.adm-hero.card`: copy on the left, one action on the right. */
export function AcsHero({
    children,
    action,
}: {
    children: ReactNode;
    action?: ReactNode;
}) {
    return (
        <div className="pm-acs-hero">
            <div>{children}</div>
            {action}
        </div>
    );
}

/** Prototype `p.notice`. */
export function AcsNotice({ children }: { children: ReactNode }) {
    return <p className="pm-acs-notice">{children}</p>;
}

export type AcsTone = 'neutral' | 'success' | 'warning' | 'error';

/** Prototype `note(s, kind)`: `p.launch-state.state-{kind}`. */
export function AcsState({
    tone = 'neutral',
    children,
    role,
}: {
    tone?: AcsTone;
    children: ReactNode;
    role?: 'status' | 'alert';
}) {
    return (
        <p className={`pm-acs-state pm-acs-state--${tone}`} role={role}>
            {children}
        </p>
    );
}

/** Prototype `.rb-actions` row. */
export function AcsActions({ children }: { children: ReactNode }) {
    return <div className="pm-acs-actions">{children}</div>;
}

/** Prototype `.adm-version` row used for releases, built-in courses and lesson job rows. */
export function AcsVersionRow({
    children,
    className,
    as: Tag = 'article',
}: {
    children: ReactNode;
    className?: string;
    as?: 'article' | 'div';
}) {
    return (
        <Tag className={acsClass('pm-acs-version', className)}>{children}</Tag>
    );
}

/** Small inline loading indicator with a visible label (the spinner itself is hidden from screen readers). */
export function AcsSpinner({ children }: { children?: ReactNode }) {
    return (
        <span className="pm-acs-loading">
            <span className="pm-acs-spinner" aria-hidden="true" />
            {children}
        </span>
    );
}
