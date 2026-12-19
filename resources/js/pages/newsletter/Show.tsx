import { Head, Link } from '@inertiajs/react';
import {
    ArticleView,
    type Article,
} from '@/components/admin/newsletter/ArticleView';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { applicationUrl } from '@/lib/application-url';

export default function NewsletterShow({
    issue,
}: {
    issue: Article & { meta_description: string };
}) {
    return (
        <PublicLayout siteLayout>
            <Head title={issue.title}>
                <meta name="description" content={issue.meta_description} />
            </Head>
            <div className="nl-newsroom-public"><div className="nl-newsroom-surface">
                <div className="nl-newsroom-detail"><nav aria-label="Breadcrumb"><Link href={applicationUrl('/newsroom')}>Newsroom</Link><span aria-hidden="true">›</span><span>{issue.category}</span></nav><ArticleView article={issue} /><Link className="nl-newsroom-back" href={applicationUrl('/newsroom')}>← Back to Newsroom</Link></div>
            </div></div>
        </PublicLayout>
    );
}
