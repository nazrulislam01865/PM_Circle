import { Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import {
    ArticleView,
    type Article,
} from '@/components/admin/newsletter/ArticleView';
import {
    InsightActions,
    InsightByline,
    useInsightBookmark,
    type EngagedArticle,
} from '@/components/trends/InsightActions';
import {
    InsightDiscussion,
    type InsightCommentPage,
} from '@/components/trends/InsightDiscussion';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { applicationUrl } from '@/lib/application-url';
import '../../../css/pm-insights.css';
import '../../../css/pm-insights-reader-v2.css';

type Issue = Article &
    EngagedArticle & {
        meta_description: string;
        readMinutes: number;
        /** False when Auto mode published the article without an editor. */
        reviewed: boolean;
    };
const settings = {
    saveEnabled: true,
    shareEnabled: true,
    commentsEnabled: true,
};

/** The Insights author row, actions and discussion, pointed at the Newsroom's own endpoints. */
export default function NewsletterShow({
    issue,
    comments,
}: {
    issue: Issue;
    comments: InsightCommentPage;
}) {
    const href = `/newsroom/${issue.slug}`;
    const bookmark = useInsightBookmark(issue, undefined, href);
    const [count, setCount] = useState(issue.commentCount ?? 0);
    const actions = {
        article: issue,
        settings,
        bookmark,
        count,
        href,
        subject: 'article',
        detail: true,
    };
    return (
        <PublicLayout siteLayout>
            <Head title={issue.title}>
                <meta name="description" content={issue.meta_description} />
            </Head>
            <div className="nl-newsroom-public">
                <div className="nl-newsroom-surface">
                    <div className="nl-newsroom-detail">
                        <nav aria-label="Breadcrumb">
                            <Link href={applicationUrl('/newsroom')}>
                                Newsroom
                            </Link>
                            <span aria-hidden="true">›</span>
                            <span>{issue.category}</span>
                        </nav>
                        <ArticleView
                            article={issue}
                            byline={
                                <div className="pm-insights nl-newsroom-byline">
                                    <InsightByline
                                        name="PMwaypoint Newsroom"
                                        date={
                                            issue.published_at
                                                ? `${issue.published_at.replace(' ', 'T')}Z`
                                                : ''
                                        }
                                        readMinutes={issue.readMinutes}
                                        note={
                                            issue.reviewed
                                                ? 'AI assisted, editor reviewed'
                                                : 'AI assisted'
                                        }
                                    >
                                        <InsightActions {...actions} top />
                                    </InsightByline>
                                </div>
                            }
                        />
                        <div className="pm-insights nl-newsroom-engagement">
                            <InsightActions {...actions} />
                            <InsightDiscussion
                                key={issue.slug}
                                slug={issue.slug}
                                href={href}
                                initial={comments}
                                count={count}
                                onCount={setCount}
                            />
                        </div>
                        <Link
                            className="nl-newsroom-back"
                            href={applicationUrl('/newsroom')}
                        >
                            ← Back to Newsroom
                        </Link>
                    </div>
                </div>
            </div>
        </PublicLayout>
    );
}
