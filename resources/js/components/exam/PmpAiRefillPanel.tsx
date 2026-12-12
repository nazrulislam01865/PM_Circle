import { applicationUrl } from '@/lib/application-url';
import { ArrowRight, Info, ShoppingCart } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

type CreditPackage = {
    id: number;
    code: string;
    title: string;
    credits: number;
    price_minor: number;
    currency: 'BDT';
    expires_after_days: number | null;
};
type Provider = 'bkash' | 'sslcommerz';
type PackagesResponse = { enabled: boolean; eligible: boolean; payment_free: boolean; remaining_refills: number; providers: Provider[]; packages: CreditPackage[] };
type CheckoutResponse = { checkout_url?: string; code?: string; status?: string; payment_status?: string; credits?: number; remaining_refills?: number };
const methods: { id: Provider; label: string }[] = [{ id: 'bkash', label: 'bKash' }, { id: 'sslcommerz', label: 'SSLCommerz' }];
const priceLabel = (minor: number) => new Intl.NumberFormat('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(minor / 100) + ' BDT';

/** The central credit wallet and verified billing pipeline own all prices and settlement. */
export function PmpAiRefillPanel({ eligible, onRefilled }: { eligible: boolean; onRefilled?: () => void }) {
    const group = useId();
    const [catalog, setCatalog] = useState<PackagesResponse | null>(null);
    const [selected, setSelected] = useState<number | null>(null);
    const [provider, setProvider] = useState<Provider | null>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const checkoutKeys = useRef(new Map<string, string>());
    const checkoutBusy = useRef(false);

    useEffect(() => {
        const controller = new AbortController();
        fetch(applicationUrl('/billing/ai-packages'), {
            credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
            headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        }).then(async response => {
            if (!response.ok) throw new Error('AI credit packages could not be loaded.');
            const data = await response.json() as PackagesResponse;
            if (!Array.isArray(data.packages) || !Array.isArray(data.providers)) throw new Error('Invalid AI credit package data.');
            if (controller.signal.aborted) return;
            setCatalog(data);
            setSelected(data.packages[0]?.id ?? null);
            setProvider(methods.find(method => data.providers.includes(method.id))?.id ?? null);
        }).catch((reason: unknown) => {
            if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Could not load packages.');
        }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, []);

    const pack = catalog?.packages.find(item => item.id === selected);
    const paymentFree = catalog?.payment_free === true;
    const allowed = catalog?.eligible ?? eligible;
    const enabled = Boolean(allowed && catalog?.enabled && pack && (provider && catalog.providers.includes(provider)));
    const checkout = async () => {
        if (!enabled || !pack || !provider || checkoutBusy.current) return;
        checkoutBusy.current = true;
        setSubmitting(true);
        setError('');
        setSuccess('');
        try {
            // Keep the same key even if the member temporarily selects another pack or method.
            const intent = `${pack.id}:${paymentFree ? 'simulation' : 'live'}:${provider}`;
            const key = checkoutKeys.current.get(intent) ?? crypto.randomUUID();
            checkoutKeys.current.set(intent, key);
            const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
            const response = await fetch(applicationUrl(paymentFree ? '/billing/ai-refill' : '/billing/ai-checkout'), {
                method: 'POST', credentials: 'same-origin',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': token },
                body: JSON.stringify({ package_id: pack.id, client_request_key: key, provider }),
            });
            const result = await response.json() as CheckoutResponse;
            if (!response.ok) throw new Error(result.code === 'REFILL_DAILY_LIMIT' ? 'Your temporary refill limit has been reached. Try again tomorrow.'
                : result.code === 'REFILL_MODE_DISABLED' ? 'Temporary refills are no longer available. Reopen this panel.'
                : response.status === 419
                ? 'Your session expired. Reload the page before checkout.'
                : response.status === 403 ? 'Your current plan cannot purchase AI credits.'
                : response.status === 404 ? 'This package is no longer available. Reopen AI Usage to refresh the options.'
                : 'Refill is unavailable. Please try again.');
            if (paymentFree) {
                if (result.status !== 'granted' || result.payment_status !== 'simulated_paid' || typeof result.credits !== 'number' || typeof result.remaining_refills !== 'number') {
                    throw new Error('Could not confirm the refill. Retry to check the same request.');
                }
                const remaining = result.remaining_refills;
                setCatalog(old => old ? { ...old, remaining_refills: remaining, enabled: remaining > 0 && old.eligible } : old);
                setSuccess(`${result.credits.toLocaleString('en-BD')} credits added to your wallet. Test payment completed; no money was collected.`);
                checkoutKeys.current.delete(intent);
                setSubmitting(false);
                checkoutBusy.current = false;
                onRefilled?.();
                return;
            }
            if (!result.checkout_url || !result.checkout_url.startsWith('https://')) {
                throw new Error('The payment link is unavailable. Check your order before trying again.');
            }
            // The backend validates the provider's HTTPS checkout domain before returning this URL.
            window.location.assign(result.checkout_url);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Checkout could not be started.');
            setSubmitting(false);
            checkoutBusy.current = false;
        }
    };

    return <section className="pm-pmp-panel pm-pmp-refill" aria-labelledby="pm-pmp-refill-title">
        <div className="pm-pmp-refill-heading"><span className="pm-pmp-icon-tile" aria-hidden="true"><ShoppingCart/></span>
            <h2 id="pm-pmp-refill-title">Refill AI credits</h2></div>
        <p className="pm-pmp-refill-description">Add more AI credits for eligible explanations, follow-up questions and study assistance.</p>
        {loading ? <p className="pm-pmp-muted" role="status">Loading available packs…</p> : <>
            <fieldset disabled={submitting}><legend>Choose a credit pack</legend>
                <div className="pm-pmp-refill-options">
                    {catalog?.packages.map(item => <label key={item.id} className={selected === item.id ? 'is-selected' : ''}>
                        <input type="radio" name={`${group}-pack`} value={item.id} checked={selected === item.id} onChange={() => { setSelected(item.id); setError(''); }}/>
                        <span><strong>{Number(item.credits).toLocaleString('en-BD')} credits</strong>
                            <span className="pm-pmp-refill-pack-title">{item.title}{item.expires_after_days ? ` · Valid ${item.expires_after_days} days` : ''}</span></span>
                        <b>{priceLabel(item.price_minor)}</b>
                    </label>)}
                    {!catalog?.packages.length && <p className="pm-pmp-muted">No refill packs are currently available.</p>}
                </div>
            </fieldset>
            <fieldset disabled={submitting}><legend>Choose a payment method</legend>
                <div className="pm-pmp-refill-options">{methods.map(method => {
                    const available = Boolean(catalog?.enabled && catalog.providers.includes(method.id));
                    return <label key={method.id} className={`${provider === method.id && available ? 'is-selected' : ''}${available ? '' : ' is-unavailable'}`}>
                        <input type="radio" name={`${group}-provider`} value={method.id} checked={provider === method.id && available} disabled={!available} onChange={() => {setProvider(method.id); setError('');}}/>
                        <strong>{method.label} · BDT</strong>{!available && <small>Unavailable</small>}
                    </label>;
                })}</div>
            </fieldset>
            <div className="pm-pmp-refill-total"><strong>Total</strong><b>{pack ? priceLabel(pack.price_minor) : '—'}</b></div>
            {paymentFree && <p className="pm-pmp-muted" role="status">Test payment mode. No money will be collected.</p>}
            <button type="button" className="pm-pmp-primary" disabled={!enabled || submitting}
                onClick={() => void checkout()}>{submitting ? (paymentFree ? 'Adding credits…' : 'Opening checkout…') : 'Continue to payment'} <ArrowRight size={17}/></button>
            {!allowed ? <p className="pm-pmp-refill-unavailable" role="status">Your current membership does not include AI credit purchases.</p>
                : !catalog?.enabled && <p className="pm-pmp-refill-unavailable" role="status">{paymentFree ? 'Your temporary refill limit has been reached for today.' : 'Payment is not currently available.'}</p>}
        </>}
        {success && <p role="status" className="pm-pmp-muted">{success}</p>}
        {error && <p className="pm-pmp-action-error" role="alert">{error}</p>}
        <p className="pm-pmp-refill-note"><Info size={14} aria-hidden="true"/> Refilled credits do not unlock restricted membership features or increase feature limits.</p>
    </section>;
}
