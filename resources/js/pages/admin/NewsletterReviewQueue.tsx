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

const filters = [
    { key: 'all', label: 'All' },
    { key: 'review', label: 'To review' },
    { key: 'scheduled', label: 'Scheduled' },
    { key: 'published', label: 'Published' },
    { key: 'rejected', label: 'Rejected' },
] as const;
type Show = (typeof filters)[number]['key'];

type Props = StudioProps & {
    show: Show;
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
const address = (show: Show, page: number, issue?: number) =>
    applicationUrl(
        `/admin/newsletter/review?show=${show}&page=${page}${issue ? `&issue=${issue}` : ''}`,
    );

/** On narrow screens the editor sits below the list, so bring it into view. */
const showEditor = () =>
    requestAnimationFrame(() => {
        const editor = document.querySelector('.nl-editor');
        if (editor && editor.getBoundingClientRect().top > window.innerHeight)
            editor.scrollIntoView();
    });

export default function NewsletterReviewQueue({
    show,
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
            title="Review & publish"
            subtitle="Pick an article, edit anything you like, then approve it to go live."
            studio={studio}
            viewing={issue?.id}
        >
            <div className="nl-review" aria-busy={loading}>
                <section className="nl-card nl-queue" aria-label="Articles">
                    <header>
                        <h2>Articles</h2>
                        <span className="nl-mono">
                            {issues.total}{' '}
                            {issues.total === 1 ? 'item' : 'items'}
                        </span>
                    </header>
                    <nav className="nl-show" aria-label="Show articles">
                        {filters.map((item) => (
                            <Link
                                {...busy}
                                key={item.key}
                                preserveScroll
                                href={address(item.key, 1)}
                                aria-current={
                                    item.key === show ? 'true' : undefined
                                }
                            >
                                {item.label}
                                {item.key === 'review' &&
                                    studio.pendingReviews > 0 && (
                                        <b>{studio.pendingReviews}</b>
                                    )}
                            </Link>
                        ))}
                    </nav>
                    {issues.data.length ? (
                        <ul>
                            {issues.data.map((row) => (
                                <li key={row.id}>
                                    <Link
                                        {...busy}
                                        preserveScroll
                                        onSuccess={showEditor}
                                        href={address(show, issues.page, row.id)}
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
                                            <span
                                                title="How sure AI is about its own article. It is not a fact check."
                                            >
                                                AI confidence {row.confidence}%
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
                        <p>
                            {show === 'all'
                                ? 'No articles yet.'
                                : 'No articles here.'}
                        </p>
                    )}
                    {issues.pages > 1 && (
                        <nav className="nl-pager" aria-label="Article pages">
                            {issues.page > 1 && (
                                <Link {...busy} href={address(show, issues.page - 1)}>
                                    ← Newer
                                </Link>
                            )}
                            <span>
                                Page {issues.page} of {issues.pages}
                            </span>
                            {issues.page < issues.pages && (
                                <Link {...busy} href={address(show, issues.page + 1)}>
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
                        <h2>
                            {show === 'all'
                                ? 'No articles yet'
                                : 'Nothing here right now'}
                        </h2>
                        <p>
                            Use Write an article at the top of the page. It
                            appears here when AI has finished.
                        </p>
                    </div>
                )}
            </div>
        </NewsletterStudio>
    );
}
