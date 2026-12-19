import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { NewsletterStudio } from '@/components/admin/newsletter/NewsletterStudio';
import {
    CanvasArticle,
    CanvasFeed,
    deviceOptions,
    PreviewCanvas,
    Segments,
    type Device,
    type FeedItem,
} from '@/components/admin/newsletter/PreviewCanvas';
import type { Issue, StudioProps } from '@/components/admin/newsletter/types';
import { applicationUrl } from '@/lib/application-url';

type View = 'feed' | 'detail';
const address = (id: number | undefined, view: View, page = 1) =>
    applicationUrl(
        `/admin/newsletter/preview${id ? `/${id}` : ''}?view=${view}&page=${page}`,
    );

export default function NewsletterPreview({
    issue,
    view,
    feed,
    publicPages,
    ...studio
}: StudioProps & {
    issue: Issue | null;
    view: View;
    feed: { data: FeedItem[]; page: number; pages: number };
    publicPages: boolean;
}) {
    const [device, setDevice] = useState<Device>('desktop');
    const timezone = studio.settings.timezone;
    const show = (id: number | undefined, next: View) =>
        router.visit(address(id, next, feed.page), {
            preserveState: true,
            preserveScroll: next === view,
        });
    const isPrivate =
        issue && (issue.status !== 'published' || issue.has_changes);

    return (
        <NewsletterStudio tab="preview" title="Live Preview" studio={studio}>
            <div className="nl-card nl-preview-bar">
                <Segments
                    label="Preview mode"
                    value={view}
                    options={[
                        ['feed', 'Newsroom feed'],
                        ['detail', 'Article detail view'],
                    ]}
                    onChange={(next) => show(issue?.id, next)}
                />
                {isPrivate && (
                    <p className="nl-private" role="status">
                        <b>Private preview</b>{' '}
                        {issue.status === 'published'
                            ? 'These saved edits are not live yet.'
                            : 'Only editors can see this article.'}{' '}
                        <Link
                            href={applicationUrl(
                                `/admin/newsletter/review?issue=${issue.id}`,
                            )}
                        >
                            Open in Review Queue
                        </Link>
                    </p>
                )}
                <div className="nl-viewport">
                    <span aria-hidden="true">Viewport:</span>
                    <Segments
                        label="Viewport"
                        value={device}
                        options={deviceOptions}
                        onChange={setDevice}
                    />
                </div>
            </div>
            <PreviewCanvas device={device} timezone={timezone}>
                {!issue ? (
                    <div className="nl-empty">
                        <h2>Nothing is published yet</h2>
                        <p>
                            Articles appear here once they are approved. Open a
                            draft from the Review Queue to preview it.
                        </p>
                        <Link
                            className="nl-button is-navy"
                            href={applicationUrl('/admin/newsletter/review')}
                        >
                            Open Review Queue
                        </Link>
                    </div>
                ) : view === 'detail' ? (
                    <CanvasArticle article={issue} />
                ) : (
                    <CanvasFeed
                        lead={{
                            ...issue,
                            isDraft: issue.status !== 'published',
                            isPrivate: !!isPrivate,
                        }}
                        verifiedSources={
                            issue.sources.filter((source) => source.live).length
                        }
                        items={feed.data}
                        timezone={timezone}
                        publicPages={publicPages}
                        onOpen={(id) => show(id, 'detail')}
                    />
                )}
            </PreviewCanvas>
            {view === 'feed' && feed.pages > 1 && (
                <nav className="nl-card nl-pager" aria-label="Feed pages">
                    {feed.page > 1 && (
                        <Link href={address(undefined, 'feed', feed.page - 1)}>
                            ← Newer
                        </Link>
                    )}
                    <span>
                        Page {feed.page} of {feed.pages}
                    </span>
                    {feed.page < feed.pages && (
                        <Link href={address(undefined, 'feed', feed.page + 1)}>
                            Older →
                        </Link>
                    )}
                </nav>
            )}
        </NewsletterStudio>
    );
}
