import type { GenUsage } from '@/components/admin/ai/GenerationUsage';
import type { CourseUpdatePlan } from '@/components/admin/course-updates/types';

/** Admin AI course authoring. Shapes are the binding backend/frontend contract. */
export type AcsStage =
    | 'draft'
    | 'outline'
    | 'lessons'
    | 'in_review'
    | 'approved'
    | 'published';
export type AcsTier = 'Free' | 'Plus' | 'Premium';
export type AcsLevel = 'Foundations' | 'Intermediate' | 'Advanced';
export type AcsJobStatus =
    | 'queued'
    | 'running'
    | 'completed'
    | 'timed_out'
    | 'blocked_by_limits'
    | 'provider_paused'
    | 'failed';

export interface AcsPermissions {
    canCreate: boolean;
    canEdit: boolean;
    canReview: boolean;
    canPublish: boolean;
    isAdminView: boolean;
    publishEnabled: boolean;
}

export interface AcsBrief {
    language: 'English' | 'Bangla';
    mode: 'ai' | 'manual';
    goals: string[];
    minutes: number;
    count: number;
    prerequisites: string;
    context: string;
    tone: string;
    references: string[];
    constraints: string;
    visual: string;
    tags: string[];
}

/** `lessons` are the positions of the lessons that name this source. */
export interface AcsCourseSources {
    origin: 'ai' | 'author' | 'none';
    status: 'found' | 'none' | 'failed' | 'unavailable' | null;
    items: { title: string; url: string; summary: string; lessons: number[] }[];
}

/** Course page text for the course library. `missing` lists the fields that are still blank. */
export interface AcsCourseDetails {
    overview: string;
    note: string;
    faq: { question: string; answer: string }[];
    modules: { module: string; summary: string }[];
    missing: string[];
}

export type AcsKnowledgeCheckKind = 'question' | 'scenario';
export type AcsDifficulty = 'Easy' | 'Moderate' | 'Hard';

/** Contract round 2: one lesson knowledge check, modelled like the course question bank. */
export interface AcsKnowledgeCheck {
    kind: AcsKnowledgeCheckKind;
    difficulty: AcsDifficulty;
    /** A value from options.questionTypes (single_choice, multiple_choice, true_false, fill_blank, numeric, open_ended). */
    questionType: string;
    prompt: string;
    scenarioText: string;
    /** '' when unused by the question type; true_false uses A = True, B = False. */
    options: { A: string; B: string; C: string; D: string };
    /** Letter(s) for choice types ("A", "A,C"), accepted answers (one per line), a number or a sample answer. */
    correctOption: string;
    explanation: string;
    /** Why each available option is right or wrong. */
    optionExplanations?: Partial<Record<'A' | 'B' | 'C' | 'D', string>>;
    /** One-based reading block to read again after a wrong answer. */
    revisitSectionOrder?: number;
}

export interface AcsGlossaryTerm {
    term: string;
    meaning: string;
}

export interface AcsQuestionAnswer {
    question: string;
    answer: string;
}

export interface AcsLessonContent {
    module: string;
    blocks: { title: string; text: string }[];
    takeaways: string[];
    prompt: string;
    cue: { front: string; back: string };
    quiz: {
        q: string;
        options: [string, string, string];
        correct: 0 | 1 | 2;
        why: string;
    };
    /** Contract round 2. Older drafts are presented with [] / null. */
    knowledgeChecks: AcsKnowledgeCheck[];
    glossary: AcsGlossaryTerm[];
    scenario: AcsQuestionAnswer | null;
    faq: AcsQuestionAnswer[];
    /** Empty on older drafts. */
    readingHeading?: string;
    example?: string;
    whenToApply?: string;
}

export interface AcsLesson {
    id: number;
    position: number;
    title: string;
    module: string;
    outcome: string;
    minutes: number;
    seed: 'ai' | 'manual';
    content: AcsLessonContent | null;
    starter: boolean;
    reviewed: boolean;
    pictures: AcsLessonPicture[];
    visuals: AcsLessonVisual[];
    /** Why the lesson cannot be marked reviewed yet. */
    visualsBlocker: string | null;
}

/** One table, chart, process, statistic or picture in the lesson text, with the reviewer's decision. */
export interface AcsLessonVisual {
    id: string;
    /** picture: AI chose it but it has no image yet. image: a generated or uploaded picture. */
    kind: 'table' | 'chart' | 'flow' | 'stat' | 'picture' | 'image';
    source: string;
    section: string;
    target: string | null;
    approved: boolean;
}

/** A picture AI suggested for a lesson, or one that was generated and is in the lesson text. */
/** One finished version of a cover or lesson picture, kept so the author can go back to it. */
export interface AcsImageVersion {
    id: string;
    number: number;
    current: boolean;
    at: string;
    description: string;
    /** What was asked when this version was edited from another one. */
    change: string | null;
    url: string;
}

export interface AcsLessonPicture {
    target: string;
    description: string;
    status: 'suggested' | 'queued' | 'running' | 'ready' | 'rejected' | 'failed' | 'unknown';
    previewUrl: string | null;
    versions: AcsImageVersion[];
    /** False when it was made before the cover now in use. */
    matchesCover: boolean;
    usage: GenUsage | null;
    error: string | null;
}

export interface AcsJob {
    id: number;
    /** "AC-{id}" */
    label: string;
    step: 'outline' | 'lessons' | 'details';
    lessonId: number | null;
    /** Lesson being generated now while the job is queued or running; null otherwise. */
    currentLessonId: number | null;
    /** Lesson title, 'Outline' or 'Lesson drafts'. */
    name: string;
    status: AcsJobStatus;
    /** Queued | Running | Completed | Timed out | Blocked by limits | Provider paused | Failed */
    statusLabel: string;
    attempts: number;
    estimateTokens: number;
    actualTokens: number;
    usage?: GenUsage | null;
    canRetry: boolean;
    createdAt: string;
    /** Why a finished job did not complete; null while queued, running or completed. */
    reason: string | null;
    /** Finished and total steps while the job is queued or running; null afterwards. */
    progress: {
        done: number;
        total: number;
        /** Seconds the current step has been running. */
        elapsed: number;
        current: string | null;
    } | null;
    /** Course generation settings link, set only when the job is provider_paused. */
    setupHref: string | null;
}

/** Everything AI has used for one course: writing, cover and lesson pictures. */
export interface AcsAiUsage {
    tokens: number;
    cost: number;
    estimated: boolean;
    /** True while a request is still open, so the numbers will grow. */
    active: boolean;
    parts: { key: string; label: string; tokens: number; cost: number }[];
}

export interface AcsQa {
    passing: boolean;
    current: boolean;
    issues: { name: string; missing: string[] }[];
    checkedAt: string;
}

export interface AcsRollup {
    viewed: number;
    enrolled: number;
    progressing: number;
    completed: number;
    ratingAverage: number | null;
    ratingCount: number;
}

export interface AcsDraftSummary {
    id: number;
    title: string;
    stage: AcsStage;
    stageLabel: string;
    tier: AcsTier;
    lessonCount: number;
    reviewedCount: number;
    step: number;
    hasRelease: boolean;
    rollup: AcsRollup | null;
    /** Course library course made from this draft; null when there is none or it was deleted. */
    courseId: number | null;
    enrolledCount: number;
    latestJobIssue: boolean;
    /** Whether this person may change the course. */
    canEdit: boolean;
    updatedAt: string;
    /** Contract change: analytics link for the latest release; null when never published. */
    analyticsHref?: string | null;
    /** Published versions of the course; null when never published. */
    historyHref?: string | null;
}

export interface AcsCourseCover {
    status: 'missing' | 'queued' | 'running' | 'ready' | 'stale' | 'failed' | 'unknown';
    required: boolean;
    enabled: boolean;
    canGenerate: boolean;
    setupHref: string | null;
    previewUrl: string | null;
    generateUrl: string;
    /** What the author asked the picture to show. */
    prompt: string;
    removeUrl: string;
    versions?: AcsImageVersion[];
    approved?: boolean;
    /** May approve it or go back to an earlier version. */
    canDecide?: boolean;
    canRemove: boolean;
    error: string | null;
    /** Opaque revision of the image a reviewer saw, not a storage path. */
    version: string | null;
    /** Tokens of each image request for this course, newest first. */
    usage?: { id: number; completed: boolean; inputTokens: number; outputTokens: number; cost: number; at: string }[];
    /** All image requests of this cover together. */
    spend?: GenUsage | null;
}

/** What publishing this draft would change for learners of the live course. */
export interface AcsCourseUpdate extends CourseUpdatePlan {
    live: boolean;
    learners: number;
    /** Edits made in the Course library that stay, and those changed in both places. */
    libraryKept: string[];
    libraryConflicts: string[];
    libraryPending: boolean;
    working: boolean;
    historyHref: string;
    libraryHref: string;
}

export interface AcsDraft extends AcsDraftSummary {
    /** Null until the course has been published once. */
    update?: AcsCourseUpdate | null;
    cover?: AcsCourseCover;
    /** Why pictures AI chose are not made by themselves yet. */
    pictureSet?: { waiting: 'cover_pending' | 'cover_unapproved' | 'cover_missing' | null };
    topic: string;
    level: AcsLevel;
    audience: string;
    blurb: string;
    brief: AcsBrief;
    sources: AcsCourseSources;
    details: AcsCourseDetails;
    lessons: AcsLesson[];
    qa: AcsQa | null;
    latestJob: AcsJob | null;
    aiUsage?: AcsAiUsage;
    progress: { maxStep: AcsStep; reason: string | null };
    briefComplete: boolean;
    canSubmit: boolean;
    canApprove: boolean;
    submitBlockers: string[];
    /** Catalogue category the course publishes under; null until one is chosen when the topic is not a category. */
    category: string | null;
    /** Admin page where course categories are managed. */
    categoriesHref: string;
}

export interface AcsRelease {
    id: number;
    draftId: number;
    revision: number;
    title: string;
    tier: AcsTier;
    level: AcsLevel;
    lessonCount: number;
    archived: boolean;
    publishedAt: string;
    publishedBy: string | null;
    learnerHref: string | null;
    analyticsHref: string;
}

export interface AcsSettings {
    maxLessons: number;
    maxTokens: number;
    retries: number;
    /** 100 */
    maxReleases: number;
}

export interface AcsConnection {
    status: 'Not tested' | 'Partially tested' | 'Ready' | 'Needs attention' | 'Paused';
    setupHref: string;
}

export type AcsConnectionStatus = AcsConnection['status'];

/** Courses → AI settings: course generation configuration (contract round 2). */
export interface AcsCourseCoverSettings {
    enabled: boolean;
    model: string;
    size: string;
    credential_id: number | null;
    guidance: string;
    configured: boolean;
    status: string;
    verified: boolean;
    testedAt: string | null;
    models: (AcsOption & { disabled: boolean; custom_size: boolean })[];
    sizes: string[];
    credentials: AcsOption[];
}

export interface AcsCourseGeneration {
    cover?: AcsCourseCoverSettings;
    enabled: boolean;
    model: string;
    models: AcsOption[];
    gatewayEnabled: boolean;
    providerConfigured: boolean;
    connection: {
        status: AcsConnectionStatus;
        message: string | null;
        testedAt: string | null;
    };
    maxLessons: number;
    maxTokens: number;
    retries: number;
    timeoutSeconds: number;
    aiSetupHref: string;
}

export interface AcsOption {
    value: string;
    label: string;
}

export interface AcsFormOptions {
    topics: AcsOption[];
    levels: AcsOption[];
    tiers: AcsOption[];
    languages: AcsOption[];
    tones: AcsOption[];
    visuals: AcsOption[];
    /** Tags already used in the course library. */
    tags?: AcsOption[];
    /** Contract round 2: active public question types from course master data. */
    questionTypes?: AcsOption[];
    /** Easy / Moderate / Hard. */
    difficulties?: AcsOption[];
    /** question / scenario, intersected with master data. */
    questionKinds?: AcsOption[];
}

/** A Course library course that was not made with AI course authoring. */
export interface AcsBuiltInCourse {
    id: number;
    title: string;
    isPublished: boolean;
    accessTier: string;
    level: string;
    minutes: number;
    rollup: AcsRollup;
    enrolledCount: number;
    /** Null while the course is unpublished. */
    learnerHref: string | null;
    analyticsHref: string | null;
    /** Null when the viewer may not edit this course in the Course library. */
    editHref: string | null;
    historyHref?: string | null;
    hasUnpublishedChanges?: boolean;
}

export interface AcsOverviewLinks {
    analytics: string | null;
    challengeActivity: string | null;
    newsActivity: string | null;
    aiUsage: string | null;
    testLab: string | null;
}

export interface AcsOverviewProps {
    permissions: AcsPermissions;
    lastDraft: AcsDraftSummary | null;
    inReview: number;
    approved: number;
    issueCount: number;
    latestIssueDraftId: number | null;
    links: AcsOverviewLinks;
}

export interface AcsIndexProps {
    permissions: AcsPermissions;
    filter: string;
    drafts: AcsDraftSummary[];
    builtIn: AcsBuiltInCourse[];
    archived: AcsRelease[];
    draftCount: number;
    settings: AcsSettings;
}

export interface AcsCreateProps {
    permissions: AcsPermissions;
    settings: AcsSettings;
    draftCount: number;
    options: AcsFormOptions;
}

export interface AcsReviewQueueProps {
    permissions: AcsPermissions;
    drafts: AcsDraftSummary[];
}

export interface AcsReleasesProps {
    permissions: AcsPermissions;
    releases: AcsRelease[];
    max: number;
}

export type AcsStep = 1 | 2 | 3 | 4 | 5;

export interface AcsWorkspaceProps {
    permissions: AcsPermissions;
    draft: AcsDraft;
    step: AcsStep;
    settings: AcsSettings;
    connection: AcsConnection;
    releases: AcsRelease[];
    options: AcsFormOptions;
}

export type AcsAnalyticsTab = 'performance' | 'learners' | 'feedback';

export interface AcsAnalyticsFilters {
    course: string;
    period: '7' | '30' | 'all';
    source: 'platform';
    scope: 'version' | 'family';
    tab: AcsAnalyticsTab;
}

export interface AcsFunnel {
    viewed: number;
    enrolled: number;
    started: number;
    progressing: number;
    completed: number;
    viewToEnrolPct: number | null;
}

export interface AcsLessonProgress {
    title: string;
    started: number;
    complete: number;
}

export interface AcsLearnerRow {
    code: string;
    status: string;
    enrolledAt: string | null;
    lessonsComplete: number;
    lessonsTotal: number;
    lastMilestone: string | null;
}

export interface AcsIssueReport {
    key: string;
    kind: string;
    status: 'Open' | 'Resolved';
    date: string;
    lesson: string | null;
    note: string;
}

export interface AcsFeedback {
    ratingAverage: number | null;
    ratingCount: number;
    likes: number;
    helpfulYes: number;
    helpfulResponses: number;
    notHelpful: number;
    openIssues: number;
    reports: AcsIssueReport[];
}

export interface AcsAnalyticsProps {
    permissions: AcsPermissions;
    filters: AcsAnalyticsFilters;
    courses: AcsOption[];
    funnel: AcsFunnel;
    lessons: AcsLessonProgress[] | null;
    learners: AcsLearnerRow[] | null;
    feedback: AcsFeedback | null;
    /** Contract change: data source options the backend supports (default: platform). */
    sources?: AcsOption[];
}

export interface AcsGuideProps {
    permissions: AcsPermissions;
}
