import { Head, Link } from '@inertiajs/react';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { applicationUrl } from '@/lib/application-url';

type Story = { slug: string; title: string; summary: string; category: string; published_at: string; cover: string | null; hero_alt: string; tags: string[] };
const Tags = ({ story }: { story: Story }) => story.tags.length > 0 ? <ul className="nl-article-tags" aria-label="Tags">{story.tags.map(tag => <li key={tag}>{tag}</li>)}</ul> : null;
type Props = { issues: { data: Story[]; page: number; pages: number } };
const date = (value: string) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Dhaka' }).format(new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value.replace(' ', 'T')}Z`));
const Cover = ({ story }: { story: Story }) => story.cover
    ? <img src={applicationUrl(story.cover)} alt={story.hero_alt} loading="lazy" />
    : <div className="nl-newsroom-cover-empty" role="img" aria-label="No cover image available">No cover image</div>;

export default function NewsletterIndex({ issues }: Props) {
    const [lead, ...rest] = issues.data;
    return <PublicLayout siteLayout>
        <Head title="Newsroom"><meta name="description" content="Published PMwaypoint Newsletter articles and editorial updates." /></Head>
        <div className="nl-newsroom-public">
            <div className="nl-newsroom-surface">
                {!lead ? <div className="nl-newsroom-empty"><h1>No published articles yet</h1><p>New articles will appear here after publication.</p></div> : <>
                    <article className="nl-newsroom-lead">
                        <Link href={applicationUrl(`/newsroom/${lead.slug}`)} className="nl-newsroom-lead-cover"><Cover story={lead} /></Link>
                        <div className="nl-newsroom-lead-copy"><p className="nl-newsroom-kicker">{lead.category} <span>· NEWSROOM</span></p><h1><Link href={applicationUrl(`/newsroom/${lead.slug}`)}>{lead.title}</Link></h1><p>{lead.summary}</p><Tags story={lead} /><div className="nl-newsroom-lead-foot"><time dateTime={lead.published_at}>{date(lead.published_at)}</time><Link href={applicationUrl(`/newsroom/${lead.slug}`)}>Read full story →</Link></div></div>
                    </article>
                    {rest.length > 0 && <section className="nl-newsroom-list" aria-label="Published articles"><h2>Published articles &amp; intelligence</h2><div className="nl-newsroom-grid">{rest.map(story => <article className="nl-newsroom-card" key={story.slug}><Link href={applicationUrl(`/newsroom/${story.slug}`)}><Cover story={story} /></Link><div><p className="nl-newsroom-kicker">{story.category} <span>· {date(story.published_at)}</span></p><h3><Link href={applicationUrl(`/newsroom/${story.slug}`)}>{story.title}</Link></h3><p>{story.summary}</p><Tags story={story} /></div><footer><Link href={applicationUrl(`/newsroom/${story.slug}`)}>Read full story →</Link></footer></article>)}</div></section>}
                    {issues.pages > 1 && <nav className="nl-newsroom-pages" aria-label="Newsroom pages">{issues.page > 1 && <Link href={applicationUrl(`/newsroom?page=${issues.page - 1}`)}>← Newer</Link>}<span>Page {issues.page} of {issues.pages}</span>{issues.page < issues.pages && <Link href={applicationUrl(`/newsroom?page=${issues.page + 1}`)}>Older →</Link>}</nav>}
                </>}
            </div>
        </div>
    </PublicLayout>;
}
