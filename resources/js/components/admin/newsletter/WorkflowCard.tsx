import { Link } from '@inertiajs/react';
import {
    ArrowRight,
    CalendarClock,
    CircleAlert,
    CircleCheck,
    FileSearch,
    LoaderCircle,
    PenLine,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { dateTime } from './api';
import type { StudioProps } from './types';

const review = (query: string) =>
    applicationUrl(`/admin/newsletter/review?${query}`);
const articles = (count: number) =>
    `${count} ${count === 1 ? 'article' : 'articles'}`;

/** Where the work stands and the one thing to do next, from the real state of drafts and runs. */
export function WorkflowCard({
    studio,
    writing,
    following,
    viewing,
    onWrite,
}: {
    studio: StudioProps;
    writing: boolean;
    /** This page started the article, so its progress can be opened here. */
    following: boolean;
    /** The article already open in the Review Queue. */
    viewing?: number;
    onWrite: () => void;
}) {
    const { can } = useAdminAccess();
    const { overview, pendingReviews, automation, settings } = studio;
    const waiting = pendingReviews > 0;
    const next: {
        tone: 'busy' | 'todo' | 'alert' | 'calm';
        title: string;
        detail: string;
        action?: ReactNode;
    } = writing
        ? {
              tone: 'busy',
              title: overview.worker
                  ? 'AI is writing an article'
                  : 'An article is waiting to be written',
              detail: overview.worker
                  ? 'This usually takes about a minute. You can keep working; it appears in the Review Queue when it is ready.'
                  : 'It starts as soon as the queue worker is running.',
              action: following ? (
                  <button type="button" className="nl-button" onClick={onWrite}>
                      See progress
                  </button>
              ) : (
                  <Link
                      className="nl-button"
                      href={applicationUrl('/admin/newsletter/logs')}
                  >
                      See progress
                  </Link>
              ),
          }
        : waiting
          ? {
                tone: 'todo',
                title: `${articles(pendingReviews)} ${pendingReviews === 1 ? 'is' : 'are'} waiting for your review`,
                detail: 'Read it, change anything you want, then approve it. Nothing goes live before that.',
                action:
                    overview.reviewIssue !== null &&
                    overview.reviewIssue !== viewing ? (
                        <Link
                            className="nl-button is-blue"
                            href={review(
                                `show=review&issue=${overview.reviewIssue}`,
                            )}
                        >
                            Start reviewing{' '}
                            <ArrowRight size={16} aria-hidden="true" />
                        </Link>
                    ) : undefined,
            }
          : overview.failure
            ? {
                  tone: 'alert',
                  title: 'The last article could not be written',
                  detail: overview.failure,
                  action: can('newsletter.create') && (
                      <button
                          type="button"
                          className="nl-button is-blue"
                          onClick={onWrite}
                      >
                          Try again
                      </button>
                  ),
              }
            : overview.scheduled > 0
              ? {
                    tone: 'calm',
                    title: `Next article goes live ${dateTime(overview.nextPublication, settings.timezone)}`,
                    detail: `${articles(overview.scheduled)} scheduled. Nothing needs your attention.`,
                }
              : automation.active && automation.next
                ? {
                      tone: 'calm',
                      title: `AI writes the next article for ${dateTime(automation.next, settings.timezone)}`,
                      detail: 'Automatic publishing is on. You only step in when an article needs a review.',
                    }
                : {
                      tone: 'calm',
                      title: 'You are all caught up',
                      detail: 'Nothing is waiting. Press Write an article to start a new one.',
                    };
    const Icon = {
        busy: LoaderCircle,
        todo: FileSearch,
        alert: CircleAlert,
        calm: CircleCheck,
    }[next.tone];
    const stages = [
        {
            key: 'review',
            label: 'To review',
            value: pendingReviews,
            Icon: FileSearch,
        },
        {
            key: 'scheduled',
            label: 'Scheduled',
            value: overview.scheduled,
            Icon: CalendarClock,
        },
        {
            key: 'published',
            label: 'Published',
            value: overview.published,
            Icon: CircleCheck,
        },
    ];
    return (
        <section className="nl-card nl-workflow" aria-label="What to do next">
            <div className={`nl-next is-${next.tone}`}>
                <span className="nl-next-icon" aria-hidden="true">
                    <Icon
                        size={22}
                        className={
                            next.tone === 'busy'
                                ? 'animate-spin motion-reduce:animate-none'
                                : undefined
                        }
                    />
                </span>
                <div role="status">
                    <h2>{next.title}</h2>
                    <p>{next.detail}</p>
                </div>
                {next.action}
            </div>
            <ol className="nl-flow-steps" aria-label="Article stages">
                <li className={writing ? 'is-active' : undefined}>
                    <span>
                        <PenLine size={16} aria-hidden="true" /> Writing
                    </span>
                    <strong>{writing ? 1 : 0}</strong>
                </li>
                {stages.map(({ key, label, value, Icon: StageIcon }) => (
                    <li
                        key={key}
                        className={
                            key === 'review' && waiting && !writing
                                ? 'is-active'
                                : undefined
                        }
                    >
                        <Link href={review(`show=${key}`)}>
                            <span>
                                <StageIcon size={16} aria-hidden="true" />{' '}
                                {label}
                            </span>
                            <strong>{value}</strong>
                        </Link>
                    </li>
                ))}
            </ol>
            {!overview.worker && (
                <p className="nl-note is-warning">
                    <strong>The queue worker is not running,</strong> so new
                    articles and images wait. Start it on the server with{' '}
                    <code>
                        php artisan queue:work --queue={overview.queue}{' '}
                        --tries=1 --timeout=175
                    </code>
                </p>
            )}
        </section>
    );
}
