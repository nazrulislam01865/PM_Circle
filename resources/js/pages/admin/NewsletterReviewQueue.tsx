import { Link } from '@inertiajs/react';
import { useState } from 'react';
import { NewsletterStudio } from '@/components/admin/newsletter/NewsletterStudio';
import { ReviewEditor } from '@/components/admin/newsletter/ReviewEditor';
import { shortTime } from '@/components/admin/newsletter/api';
import type {
    Badge,
    Issue,
    StudioProps,
} from '@/components/admin/newsletter/types';
import { applicationUrl } from '@/lib/application-url';

type Props = StudioProps & {
    issue: Issue | null;
    issues: {
        data: {
            id: number;
            title: string;
            category: string;
            confidence: number;
            badge: Badge;
            at: string;
        }[];
        total: number;
        page: number;
        pages: number;
    };
};
const address = (page: number, issue?: number) =>
    applicationUrl(
        `/admin/newsletter/review?page=${page}${issue ? `&issue=${issue}` : ''}`,
    );

/** On narrow screens the editor sits below the list, so bring it into view. */
const showEditor = () =>
    requestAnimationFrame(() => {
        const editor = document.querySelector('.nl-editor');
        if (editor && editor.getBoundingClientRect().top > window.innerHeight)
            editor.scrollIntoView();
    });

export default function NewsletterReviewQueue({
    issue,
    issues,
    ...studio
}: Props) {
    const { timezone } = studio.settings;
    const [loading, setLoading] = useState(false);
    const busy = {
        onStart: () => setLoading(true),
        onFinish: () => setLoading(false),
    };
    return (
        <NewsletterStudio
            tab="review"
            title="Review & publish queue"
            subtitle="Edit headlines, takeaways, prose, and SEO metadata inline before approving live."
            studio={studio}
        >
            <div className="nl-review" aria-busy={loading}>
                <section className="nl-card nl-queue" aria-label="Articles">
                    <header>
                        <h2>Queued &amp; recent articles</h2>
                        <span className="nl-mono">
                            {issues.total}{' '}
                            {issues.total === 1 ? 'item' : 'items'}
                        </span>
                    </header>
                    {issues.data.length ? (
                        <ul>
                            {issues.data.map((row) => (
                                <li key={row.id}>
                                    <Link
                                        {...busy}
                                        preserveScroll
                                        onSuccess={showEditor}
                                        href={address(issues.page, row.id)}
                                        aria-current={
                                            row.id === issue?.id
                                                ? 'true'
                                                : undefined
                                        }
                                    >
                                        <span>
                                            <span
                                                className={`nl-badge is-${row.badge.tone}`}
                                            >
                                                {row.badge.label}
                                            </span>
                                            <span className="nl-mono">
                                                {row.confidence}% conf
                                            </span>
                                        </span>
                                        <strong>{row.title}</strong>
                                        <small>
                                            {row.category} •{' '}
                                            {shortTime(row.at, timezone)}
                                        </small>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p>No articles yet.</p>
                    )}
                    {issues.pages > 1 && (
                        <nav className="nl-pager" aria-label="Article pages">
                            {issues.page > 1 && (
                                <Link {...busy} href={address(issues.page - 1)}>
                                    ← Newer
                                </Link>
                            )}
                            <span>
                                Page {issues.page} of {issues.pages}
                            </span>
                            {issues.page < issues.pages && (
                                <Link {...busy} href={address(issues.page + 1)}>
                                    Older →
                                </Link>
                            )}
                        </nav>
                    )}
                </section>
                {issue ? (
                    <ReviewEditor
                        key={issue.id}
                        initial={issue}
                        settings={studio.settings}
                    />
                ) : (
                    <div className="nl-card nl-empty">
                        <h2>Nothing to review yet</h2>
                        <p>
                            Drafts arrive from manual mode, and from auto mode
                            when a check needs a person.
                        </p>
                        <Link
                            className="nl-button is-navy"
                            href={applicationUrl('/admin/newsletter')}
                        >
                            Create a draft
                        </Link>
                    </div>
                )}
            </div>
        </NewsletterStudio>
    );
}
