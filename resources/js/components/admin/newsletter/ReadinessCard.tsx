import { Link } from '@inertiajs/react';
import { applicationUrl } from '@/lib/application-url';
import type { Readiness } from './types';

const states = { ok: 'Ready', warning: 'Check', blocked: 'Needs action' };

function Items({ items }: { items: Readiness['items'] }) {
    return (
        <ul>
            {items.map((item) => (
                <li key={item.key} className={`is-${item.state}`}>
                    <i aria-hidden="true" />
                    <div>
                        <strong>
                            {item.label}
                            <span className="sr-only">
                                : {states[item.state]}
                            </span>
                        </strong>
                        <p>{item.detail}</p>
                        {item.href && (
                            <Link
                                className="nl-link"
                                href={applicationUrl(item.href)}
                            >
                                Open settings
                            </Link>
                        )}
                    </div>
                </li>
            ))}
        </ul>
    );
}

/** Live state of everything a real run depends on besides the four setup steps. */
export function ReadinessCard({ readiness }: { readiness: Readiness }) {
    const problems = readiness.items.filter((item) => item.state !== 'ok');
    const ready = readiness.items.filter((item) => item.state === 'ok');
    return (
        <section
            className="nl-card nl-summary nl-readiness"
            aria-label="System check"
        >
            <div className="nl-summary-title">
                <h2>System check</h2>
                <span
                    className={`nl-mono${readiness.ready ? '' : ' is-blocked'}`}
                >
                    {!readiness.ready
                        ? 'Needs action'
                        : problems.length
                          ? 'Working'
                          : 'All good'}
                </span>
            </div>
            {problems.length > 0 && <Items items={problems} />}
            {ready.length > 0 && (
                <details className="nl-more">
                    <summary>
                        {ready.length}{' '}
                        {ready.length === 1 ? 'check' : 'checks'} passed
                    </summary>
                    <Items items={ready} />
                </details>
            )}
        </section>
    );
}
