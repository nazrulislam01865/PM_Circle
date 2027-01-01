import type { GenUsage } from '@/components/admin/ai/GenerationUsage';
import type { ImageRules } from '@/components/admin/ai/ImageRulesEditor';
import type { ConnectionDisplay } from '@/components/admin/ai/ConnectionControls';

export type Toggle = { name: string; active: boolean };
export type NewsletterSettings = {
    mode: 'auto' | 'manual';
    schedule_type: 'weekly' | 'dates';
    weekdays: number[];
    dates: string[];
    times: string[];
    timezone: string;
    max_posts_per_day: number;
    share_memory: boolean;
    topics: Toggle[];
    audiences: Toggle[];
    regions: Toggle[];
    rotation: boolean;
    freshness_hours: number;
    domain_cap: number;
    cooldown_days: number;
    similarity: number;
    breaking: boolean;
    exclusions: Toggle[];
    fallback: 'evergreen' | 'skip' | 'notify';
    confidence: number;
    word_range: string;
    headline_max: number;
    auto_seo: boolean;
    verified_urls: boolean;
    ai_layout: boolean;
    tags: boolean;
    references: boolean;
    visuals: 'always' | 'when_data' | 'off';
    /** Most pictures AI may add inside one article. */
    pictures: number;
    hero: boolean;
    hero_style: 'varied' | 'monochrome' | 'minimal' | 'abstract';
    cover_fallback: boolean;
    image_rules: ImageRules | null;
    image_instructions: string;
    max_retries: number;
    monthly_cap: number;
    setup_complete: boolean;
};
export type Automation = {
    active: boolean;
    pausedReason: string | null;
    next: string | null;
    problem: string | null;
};
export type Estimate = {
    scan: number;
    write: number;
    measured: boolean;
    scanMeasured: boolean;
    writeMeasured: boolean;
    /** Manual drafts started in the last 30 days. */
    manualRuns: number;
    scanRate: number | null;
    writeRate: number | null;
    imageCost: number | null;
    spent: number;
    /** All newsletter AI requests this month, including covers and connection tests. */
    monthTokens: number;
    /** Tokens of the latest finished article, or null before the first one. */
    lastTokens: number | null;
    runs: number;
    failed: number;
    uptime: number | null;
};
export type Readiness = {
    ready: boolean;
    enabled: boolean;
    tested: boolean;
    connection: ConnectionDisplay;
    items: {
        key: string;
        label: string;
        state: 'ok' | 'warning' | 'blocked';
        detail: string;
        href: string | null;
    }[];
};
export type StudioProps = {
    settings: NewsletterSettings;
    version: number;
    automation: Automation;
    estimate: Estimate;
    pendingReviews: number;
    overview: {
        writing: boolean;
        /** Why the newest run failed, or null. */
        failure: string | null;
        reviewIssue: number | null;
        scheduled: number;
        published: number;
        nextPublication: string | null;
        worker: boolean;
        queue: string;
    };
};
export type Stage = {
    name: string;
    detail: string;
    tokens: number | null;
    warning?: boolean;
    /** The step is working now. */
    running?: boolean;
};
export type Scenario = 'fresh' | 'duplicate' | 'empty' | 'image_timeout';
export type Simulation = {
    scenario: Scenario;
    rows: {
        label: string;
        tone: 'success' | 'warning' | 'info';
        tokens: number | null;
        result: string;
    }[];
    tokens: number;
    measured: boolean;
};
export type Run = {
    id: number;
    kind: 'auto' | 'manual' | 'simulation';
    status: 'queued' | 'running' | 'completed' | 'failed';
    outcome: string | null;
    topic: string | null;
    scenario: Scenario | null;
    stages: Stage[];
    message: string | null;
    tokens: number;
    usage: GenUsage | null;
    slot_at: string | null;
    created_at: string;
    issue_id: number | null;
    issue_title: string | null;
};
export type IssueStatus =
    | 'pending_review'
    | 'approved'
    | 'published'
    | 'rejected';
export type Source = {
    url: string;
    publisher: string;
    title: string;
    date: string;
    live?: boolean;
    checked_at?: string;
};
export type Reference = { key: string; label: string; publisher: string; url: string };
export type PageLayout = 'standard' | 'feature' | 'briefing' | 'guide';
export type PageBlock =
    | 'summary'
    | 'hero'
    | 'takeaways'
    | 'contents'
    | 'highlight'
    | 'body';
export type Presentation = {
    layout: PageLayout;
    blocks: PageBlock[];
    highlight: string | null;
};
export type Section = { id: string; text: string };
export type Badge = { label: string; tone: 'green' | 'blue' | 'amber' | 'red' };
/** One made version of a picture inside an article. Versions of the same picture share a slot. */
export type ArticlePicture = {
    id: number;
    slot: string;
    status: 'waiting' | 'queued' | 'running' | 'ready' | 'failed' | 'unknown';
    description: string;
    url: string | null;
    changed: string | null;
    /** False when the cover was replaced after this picture was made. */
    matches: boolean;
    message: string | null;
    usage: GenUsage | null;
    created_at: string;
};
export type Issue = {
    id: number;
    mode: string;
    kind: string;
    status: IssueStatus;
    geography?: string | null;
    editorial_type?: string | null;
    editorial_type_options?: string[];
    category: string;
    title: string;
    slug: string;
    summary: string;
    meta_description: string;
    body_markdown: string;
    html: string;
    contents: Section[];
    presentation: Presentation;
    confidence: number;
    hero_alt: string;
    badge: Badge;
    has_changes: boolean;
    updated_at: string;
    cover_status: string;
    cover: string | null;
    cover_message: string | null;
    cover_usage: GenUsage | null;
    pictures: ArticlePicture[];
    pictures_available: boolean;
    reject_reason: string | null;
    revision: number;
    publication_at: string | null;
    published_at: string | null;
    created_at: string;
    takeaways: string[];
    sources: Source[];
    references: Reference[];
    reference_options: Reference[];
    tags: string[];
    review_reasons: string[];
};

export const statusLabels: Record<IssueStatus, string> = {
    pending_review: 'Needs review',
    approved: 'Scheduled',
    published: 'Published',
    rejected: 'Rejected',
};
