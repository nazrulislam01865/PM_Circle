import { applicationUrl } from '@/lib/application-url';
import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { BrandArtwork } from '@/components/pm/Brand';
import { PageAvailabilityDialog } from '@/components/availability/PageAvailabilityBoundary';
import { usePageVisibility } from '@/components/availability/pageVisibility';

export default function PageUnavailable({ reason, signIn = false }: { reason: string; signIn?: boolean }) {
    const { auth } = usePage<{ auth?: { user?: { is_admin?: boolean } | null } }>().props;
    const { available } = usePageVisibility();
    const [open, setOpen] = useState(true);
    const home = auth?.user?.is_admin ? '/admin' : auth?.user ? (available('/dashboard') ? '/dashboard' : null) : (available('/') ? '/' : null);
    return <main className="pm-app min-h-screen flex items-center justify-center p-4"><Head title="Page unavailable"><meta name="robots" content="noindex"/></Head>
        <section className="pm-dash-card w-full max-w-lg p-6"><div className="pm-brand mb-4"><BrandArtwork/></div><h1>Page unavailable</h1><p>{reason}</p><div className="flex flex-wrap gap-3 mt-4">{signIn && <><Link href={applicationUrl('/login')} className="pm-button">Log in</Link><Link href={applicationUrl('/register')} className="pm-button pm-button-outline">Create account</Link></>}{home && <Link href={applicationUrl(home)} className={signIn ? 'pm-button pm-button-outline' : 'pm-button'}>{auth?.user?.is_admin ? 'Return to administration' : 'Return home'}</Link>}<button className="pm-button pm-button-outline" type="button" onClick={() => window.history.back()}>Go back</button></div></section>
        <PageAvailabilityDialog reason={open ? reason : null} onClose={() => setOpen(false)}/>
    </main>;
}
