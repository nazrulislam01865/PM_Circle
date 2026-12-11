import { Head } from '@inertiajs/react';
import { ArrowLeft, Clock, House, RefreshCw, UserRound } from 'lucide-react';
import { useState } from 'react';

type Branding = { name: string; logo_url: string; custom_logo: boolean };
type ErrorAction = { key: string; label: string; href: string; icon: 'home' | 'back' | 'user' | 'refresh' | 'clock' | null };
type ErrorData = { homeUrl?: string; status: number; title: string; description: string; illustration: string; branding: Branding; defaultBranding: Branding; actions: ErrorAction[] };
const icons = { home: House, back: ArrowLeft, user: UserRound, refresh: RefreshCw, clock: Clock };

/** Same catalog, tokens and artwork as the independent server-rendered error document. */
export default function Status({ errorPage }: { errorPage: ErrorData }) {
    const [failedLogo, setFailedLogo] = useState<string | null>(null);
    const brand = failedLogo === errorPage.branding.logo_url ? errorPage.defaultBranding : errorPage.branding;
    return <>
        <Head title={`${errorPage.status} - ${errorPage.title}`}><meta name="robots" content="noindex, nofollow" /></Head>
        <link rel="stylesheet" href="/errors/theme.css" precedence="pm-error" />
        <main className="pm-error-screen" data-pm-error-page={errorPage.status}>
            <article className="pm-error-card" aria-labelledby="pm-error-title">
                <a className="pm-error-brand" href={errorPage.homeUrl ?? '/'} aria-label="PMwaypoint home">
                    <img src={brand.logo_url} alt={brand.custom_logo ? brand.name : ''} className={brand.custom_logo ? 'pm-error-wordmark' : 'pm-error-symbol'} onError={() => setFailedLogo(brand.logo_url)} />
                    {!brand.custom_logo && <strong>{brand.name}</strong>}
                </a>
                <div className="pm-error-copy">
                    <span className="pm-error-code">{errorPage.status}</span>
                    <h1 id="pm-error-title">{errorPage.title}</h1>
                    <p>{errorPage.description}</p>
                </div>
                <img className="pm-error-art" src={errorPage.illustration} alt="" width={226} height={190} />
                <nav className="pm-error-actions" aria-label="Recovery actions">
                    {errorPage.actions.map((action, index) => {
                        const Icon = action.icon ? icons[action.icon] : null;
                        return <a key={action.key} className={`pm-error-button${index === 0 ? ' pm-error-primary' : ''}`} href={action.href}>
                            {Icon && <Icon aria-hidden="true" />}{action.label}
                        </a>;
                    })}
                </nav>
            </article>
        </main>
    </>;
}
