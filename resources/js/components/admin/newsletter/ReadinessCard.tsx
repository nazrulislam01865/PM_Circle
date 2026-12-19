import { Link } from '@inertiajs/react';
import { applicationUrl } from '@/lib/application-url';
import type { Readiness } from './types';

const states = { ok: 'Ready', warning: 'Check', blocked: 'Needs action' };

/** Live state of everything a real run depends on besides the four setup steps. */
export function ReadinessCard({ readiness }: { readiness: Readiness }) {
    return (
        <section
            className="nl-card nl-summary nl-readiness"
            aria-label="Pipeline readiness"
        >
            <div className="nl-summary-title">
                <h2>Pipeline Readiness</h2>
                <span
                    className={`nl-mono${readiness.ready ? '' : ' is-blocked'}`}
                >
                    {readiness.ready ? 'Ready' : 'Not ready'}
                </span>
            </div>
            <ul>
                {readiness.items.map((item) => (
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
        </section>
    );
}
