import { Fragment, type ReactNode } from 'react';
import type {
    PageBlock,
    Presentation,
    Reference,
    Section,
    Source,
} from './types';
import { applicationUrl } from '@/lib/application-url';
import '../../../../css/pm-article-flow.css';

export type Article = {
    title: string;
    summary: string;
    category: string;
    html: string;
    takeaways: string[];
    sources: Source[];
    references: Reference[];
    tags: string[];
    cover: string | null;
    hero_alt: string;
    published_at: string | null;
    /** Chosen by the AI from these fixed blocks and checked by the server. It never contains markup. */
    presentation: Presentation;
    contents: Section[];
};

/** The published layout, shared by the public page and Live Preview. The server has already sanitised `html`. */
export function ArticleView({
    article,
    heading: Heading = 'h1',
    byline,
}: {
    article: Article;
    heading?: 'h1' | 'h2';
    /** Replaces the plain date line. The public page passes the author row with its reader actions. */
    byline?: ReactNode;
}) {
    const { layout, blocks, highlight } = article.presentation;
    const summary = <p className="nl-article-summary">{article.summary}</p>;
    const parts: Record<PageBlock, ReactNode> = {
        summary,
        hero: article.cover && (
            <img
                src={applicationUrl(article.cover)}
                alt={article.hero_alt}
                width={1600}
                height={900}
            />
        ),
        takeaways: article.takeaways.length > 0 && (
            <section className="nl-takeaways" aria-label="Key takeaways">
                <h2>Key takeaways</h2>
                <ul>
                    {article.takeaways.map((item, index) => (
                        <li key={index}>{item}</li>
                    ))}
                </ul>
            </section>
        ),
        contents: article.contents.length > 1 && (
            <nav className="nl-article-contents" aria-label="In this article">
                <p>In this article</p>
                <ol>
                    {article.contents.map((section) => (
                        <li key={section.id}>
                            <a href={`#${section.id}`}>{section.text}</a>
                        </li>
                    ))}
                </ol>
            </nav>
        ),
        highlight: highlight && (
            <p className="nl-article-highlight">{highlight}</p>
        ),
        body: (
            <div
                className="nl-article-body"
                dangerouslySetInnerHTML={{ __html: article.html }}
            />
        ),
    };
    // A summary that comes first belongs to the heading, above the date.
    const lead = blocks[0] === 'summary';
    return (
        <article className={`nl-article is-${layout}`}>
            <header>
                <p className="nl-article-kicker">{article.category}</p>
                <Heading>{article.title}</Heading>
                {lead && summary}
                {!byline && (
                    <p className="nl-article-meta">
                        PMwaypoint Newsletter
                        {article.published_at && (
                            <>
                                {' '}
                                ·{' '}
                                <time
                                    dateTime={`${article.published_at.replace(' ', 'T')}Z`}
                                >
                                    {new Intl.DateTimeFormat('en-GB', {
                                        dateStyle: 'long',
                                        timeZone: 'UTC',
                                    }).format(
                                        new Date(
                                            `${article.published_at.replace(' ', 'T')}Z`,
                                        ),
                                    )}
                                </time>
                            </>
                        )}
                    </p>
                )}
                {article.tags.length > 0 && (
                    <ul className="nl-article-tags" aria-label="Tags">
                        {article.tags.map((tag) => (
                            <li key={tag}>{tag}</li>
                        ))}
                    </ul>
                )}
                {byline}
            </header>
            {(lead ? blocks.slice(1) : blocks).map((block) => (
                <Fragment key={block}>{parts[block]}</Fragment>
            ))}
            {article.sources.length > 0 && (
                <section className="nl-article-sources">
                    <h2>Sources</h2>
                    <ul>
                        {article.sources.map((source) => (
                            <li key={source.url}>
                                <a
                                    href={source.url}
                                    target="_blank"
                                    rel="noopener noreferrer nofollow"
                                >
                                    {source.title}
                                </a>{' '}
                                <span>
                                    {source.publisher}, {source.date}
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {article.references.length > 0 && (
                <section className="nl-article-references">
                    <h2>References</h2>
                    <ul>
                        {article.references.map((reference) => (
                            <li key={reference.key}>
                                {reference.label}
                                <span>{reference.publisher}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </article>
    );
}
