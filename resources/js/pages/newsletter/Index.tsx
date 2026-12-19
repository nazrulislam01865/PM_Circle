import { Head, Link, usePage } from '@inertiajs/react';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { applicationUrl } from '@/lib/application-url';

type Story = {
    slug: string;
    title: string;
    summary: string;
    category: string;
    published_at: string;
    cover: string | null;
    hero_alt: string;
    tags: string[];
};
type Props = {
    issues: { data: Story[]; page: number; pages: number };
    saved: boolean;
};

const date = (value: string) =>
    new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeZone: 'Asia/Dhaka',
    }).format(
        new Date(
            /[zZ]|[+-]\d\d:?\d\d$/.test(value)
                ? value
                : `${value.replace(' ', 'T')}Z`,
        ),
    );
const address = (story: Story) => applicationUrl(`/newsroom/${story.slug}`);

/** The title beside it is the real link, so the picture is decorative and skipped by the keyboard. */
const Cover = ({ story }: { story: Story }) => (
    <Link
        className="nl-news-cover"
        href={address(story)}
        tabIndex={-1}
        aria-hidden="true"
    >
        {story.cover ? (
            <img src={applicationUrl(story.cover)} alt="" loading="lazy" />
        ) : (
            <span className="nl-news-cover-empty">No cover image</span>
        )}
    </Link>
);
const Meta = ({ story }: { story: Story }) => (
    <p className="nl-news-meta">
        <span className="nl-news-pill">{story.category}</span>
        <time dateTime={story.published_at}>{date(story.published_at)}</time>
    </p>
);
const Tags = ({ story }: { story: Story }) => {
    const tags = story.tags.filter((tag) => tag !== story.category);
    return tags.length > 0 ? (
        <ul className="nl-news-tags" aria-label="Tags">
            {tags.map((tag) => (
                <li key={tag}>{tag}</li>
            ))}
        </ul>
    ) : null;
};

export default function NewsletterIndex({ issues, saved }: Props) {
    const user = usePage<{ auth?: { user?: { is_admin?: boolean } | null } }>()
        .props.auth?.user;
    const lead = saved ? undefined : issues.data[0];
    const rest = saved ? issues.data : issues.data.slice(1);
    const page = (number: number) =>
        applicationUrl(`/newsroom?${saved ? 'saved=1&' : ''}page=${number}`);

    return (
        <PublicLayout
            siteLayout
            homePrototype
            guideLayout
            active="/newsroom"
            memberBanner
            banner={
                saved
                    ? {
                          title: 'Saved articles',
                          description: 'Newsroom articles you saved to read later.',
                          parents: [{ label: 'Newsroom', href: '/newsroom' }],
                          titleId: 'pm-newsroom-title',
                      }
                    : {
                          title: 'Newsroom',
                          description:
                              'Project management news, practical guides and analysis.',
                          titleId: 'pm-newsroom-title',
                      }
            }
        >
            <Head title={saved ? 'Saved articles' : 'Newsroom'}>
                <meta
                    name="description"
                    content="Project management news, practical guides and analysis from PMwaypoint."
                />
            </Head>
            <div className="nl-news">
                <nav className="pm-workspace-tabs" aria-label="Newsroom views">
                    <Link
                        className="pm-workspace-tab"
                        href={applicationUrl('/newsroom')}
                        aria-current={saved ? undefined : 'page'}
                    >
                        Latest
                    </Link>
                    <Link
                        className="pm-workspace-tab"
                        href={applicationUrl('/newsroom?saved=1')}
                        aria-current={saved ? 'page' : undefined}
                    >
                        Saved
                    </Link>
                </nav>
                {!issues.data.length && (
                    <div className="nl-news-empty">
                        <h2>
                            {saved
                                ? 'No saved articles'
                                : 'No published articles yet'}
                        </h2>
                        <p>
                            {!saved
                                ? 'New articles will appear here after publication.'
                                : !user
                                  ? 'Log in to see the articles you saved.'
                                  : user.is_admin
                                    ? 'Saving is for member accounts. Administrators cannot save articles.'
                                    : 'Open an article and choose Save to keep it here.'}
                        </p>
                        {saved && (
                            <Link
                                className="nl-news-button is-primary"
                                href={applicationUrl(
                                    user ? '/newsroom' : '/login',
                                )}
                            >
                                {user ? 'Browse latest articles' : 'Log in'}
                            </Link>
                        )}
                    </div>
                )}
                {lead && (
                    <article className="nl-news-lead">
                        <Cover story={lead} />
                        <div className="nl-news-copy">
                            <Meta story={lead} />
                            <h2>
                                <Link href={address(lead)}>{lead.title}</Link>
                            </h2>
                            <p>{lead.summary}</p>
                            <Tags story={lead} />
                            <Link
                                className="nl-news-button is-primary"
                                href={address(lead)}
                                aria-label={`Read full story: ${lead.title}`}
                            >
                                Read full story
                            </Link>
                        </div>
                    </article>
                )}
                {rest.length > 0 && (
                    <section
                        className="nl-news-list"
                        aria-labelledby="nl-news-list-title"
                    >
                        <h2 id="nl-news-list-title">
                            {saved ? 'Your saved articles' : 'More articles'}
                        </h2>
                        <div className="nl-news-grid">
                            {rest.map((story) => (
                                <article
                                    className="nl-news-card"
                                    key={story.slug}
                                >
                                    <Cover story={story} />
                                    <div className="nl-news-copy">
                                        <Meta story={story} />
                                        <h3>
                                            <Link href={address(story)}>
                                                {story.title}
                                            </Link>
                                        </h3>
                                        <p>{story.summary}</p>
                                        <Tags story={story} />
                                    </div>
                                    <Link
                                        className="nl-news-button"
                                        href={address(story)}
                                        aria-label={`Read full story: ${story.title}`}
                                    >
                                        Read full story
                                    </Link>
                                </article>
                            ))}
                        </div>
                    </section>
                )}
                {issues.pages > 1 && (
                    <nav className="nl-news-pages" aria-label="Newsroom pages">
                        {issues.page > 1 && (
                            <Link
                                className="nl-news-button"
                                href={page(issues.page - 1)}
                            >
                                Previous
                            </Link>
                        )}
                        <span>
                            Page {issues.page} of {issues.pages}
                        </span>
                        {issues.page < issues.pages && (
                            <Link
                                className="nl-news-button"
                                href={page(issues.page + 1)}
                            >
                                Next
                            </Link>
                        )}
                    </nav>
                )}
            </div>
        </PublicLayout>
    );
}
