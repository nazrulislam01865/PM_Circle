import supportDefaults from '@/data/public-support.json';
import { Head, Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';
import './launch-panels.css';

export function LaunchPage({title, subtitle, children, reader=false, back, policy=false}: {
    title:string; subtitle:string; children:ReactNode; reader?:boolean; back?:ReactNode; policy?:boolean;
}) {
    const mainClassName = (reader ? 'reader' : 'wrap section') + ' pm-launch pmw-prototype' + (policy ? ' pm-launch-policy-surface' : '');
    return <GrowthLayout mainClassName={mainClassName}>
        <Head title={title}/>{back}<header className="intro"><h1>{title}</h1><p>{subtitle}</p></header>{children}
    </GrowthLayout>;
}
export function LaunchCard({title, children}: {title:string;children:ReactNode}) {
    return <section className="card pm-launch-card"><h2>{title}</h2>{children}</section>;
}
export function AppLink({href,children,variant='link'}:{href:string;children:ReactNode;variant?:string}) {
    return <Link className={variant} href={applicationUrl(href)}>{children}</Link>;
}
export const billingPath = '/membership?view=billing';
export const plansPath = '/membership?view=plans';
export function catalogMoney(minor: number, currency: string) {
    return new Intl.NumberFormat('en-BD', { style: 'currency', currency }).format(minor / 100);
}
export function SupportQuestions({guest=false, copy=supportDefaults.questions}:{guest?:boolean; copy?: typeof supportDefaults.questions}) {
    return <LaunchCard title={copy.title}>
        <details className="pm-launch-faq"><summary>{copy.courseQuestion}</summary><p>{copy.courseAnswer}</p><AppLink href="/learning">{copy.coursesLabel}</AppLink></details>
        <details className="pm-launch-faq"><summary>{copy.billingQuestion}</summary><p>{copy.billingAnswer}</p><AppLink href={guest ? '/login' : billingPath}>{guest?copy.signInLabel:copy.billingLabel}</AppLink></details>
        <details className="pm-launch-faq"><summary>{copy.dataQuestion}</summary><p>{copy.dataAnswer}</p><div className="pm-launch-actions"><AppLink href="/terms?view=browser-data">{copy.cookiesLabel}</AppLink><AppLink href="/privacy">{copy.privacyLabel}</AppLink></div></details>
    </LaunchCard>;
}
