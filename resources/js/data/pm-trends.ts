export type ReaderBlock =
    | { type: 'heading'; text: string; level?: number; sourceIds?: string[] }
    | { type: 'paragraph'; text: string; html?: string; sourceIds?: string[] }
    | { type: 'list'; items: string[]; ordered?: boolean; sourceIds?: string[] }
    | { type: 'callout'; title?: string; text: string; sourceIds?: string[] }
    | { type: 'stats'; items: [string, string][]; caption?: string; sourceIds?: string[] }
    | { type: 'chart'; title: string; items: [string, number][]; chartType?: 'bar' | 'line' | 'pie' | 'table'; unit?: string; note?: string; caption?: string; sourceIds?: string[] }
    | { type: 'table'; title?: string; headers: string[]; rows: string[][]; caption?: string; sourceIds?: string[] }
    | { type: 'quote'; text: string; attribution?: string; sourceIds?: string[] }
    | { type: 'image'; photo?: string; alt?: string; caption?: string; sourceIds?: string[] }
    | { type: 'code'; html?: string; text?: string }
    | { type: 'unsupported'; html?: string; text?: string; sourceIds?: string[] };

export type TrendArticle = {
    slug: string;
    reactionCount?: number;
    commentCount?: number;
    viewerReaction?: import('@/components/home/HomeEngagement').ReactionType | null;
    saved?: boolean;
    publishedAt?: string;
    title: string;
    articleTitle?: string;
    articleType?: string;
    geography?: string[];
    tags?: string[];
    eventDate?: string;
    imageAlt?: string | null;
    articleLead?: string;
    articleCategoryLabel?: string;
    summary: string;
    keyTakeaway?: string | null;
    date: string;
    listingDate?: string;
    readMinutes: number;
    category: string;
    classification: 'AI Analysis' | 'Industry Source' | 'Editorial report';
    thumbnail: string | null;
    hero?: string | null;
    attribution: string;
    sources?: { title: string; url: string; sourceId?: string; reportTitle?: string; description?: string }[];
    intro?: string;
    sample?: boolean;
    bodyHtml?: string;
    readerPresentation?: { typography?: string; fontSize?: number; inlineCitations?: string; sourceList?: string; readingSpeed?: number };
    readerDocument?: {
        schemaVersion: 1;
        blocks: ReaderBlock[];
        sources: { id?: string; title?: string; publisher?: string; published_date?: string; url: string }[];
    } | null;
    sections?: { title: string; text?: string; bullets?: string[]; chart?: string; image?: string; imageAlt?: string }[];
};

export const trendArticleHref = (slug: string) => `/insights/${encodeURIComponent(slug)}`;
