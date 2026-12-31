import type { DashboardShellData } from './dashboard';
export type LearningShell = DashboardShellData;
export type LearningPathCardData = {
    slug: string; level: string; title: string; summary: string;
    moduleCount: number; practiceCount: number; completed: number;
    total: number; progress: number; minutes: number; saved: boolean; accessTier: string;
};
export type LearningCourseCardData = {
    id: number; slug: string; modulePosition: number; firstActivityPosition: number;
    mcqPosition: number | null; mcqMinutes: number | null; mcqCompleted: boolean;
    title: string; summary: string; pathTitle: string;
    level: string; minutes: number; activityCount: number; completed: number;
    progress: number; accessTier: string; saved: boolean;
};
export type DemoCourseData = {
    slug: string;
    title: string;
    summary: string;
    category: string;
    level: string;
    minutes: number;
    thumbnail: number;
    coverUrl?: string | null;
    accessTier: 'free' | 'paid' | 'plus' | 'pro';
    rating?: number | null; reviewCount?: number; learnerCount?: number; recommendCount?: number;
    topicTags?: string[];
    objectives?: string[]; // Public course objectives for Browse learning-goal filters.
    lessonCount?: number; // Public card projection; restricted lesson content is never sent.
    addedAt?: number; courseId?: number; // Catalogue order: newest and oldest.
    enrolled: boolean;
    saved: boolean;
};
export type PublicPracticeExample = { id?: string; question: string; answer?: string | null; kind?: string; difficulty?: string; question_type?: import('@/components/learning/questionAnswerTypes').QuestionType; options?: Record<string,string>; correct_option?: string; option_explanations?: Record<string,string>|null; explanation?: string|null; incorrect_feedback?: string|null; scenario_text?: string|null; scenario_video_url?: string|null };
export type CoursePresentation = { audience?:string; language?:string; source_attribution?:string | null; course_note?:string | null; type: string; tags: string[]; provider_name: string; provider_description: string; faq: {question: string; answer: string}[]; practice_examples: PublicPracticeExample[] };
export type ContentReactionState = { total: number; viewer: string | null } | null;
export type CourseReviewReply = { id: number; body: string; own: boolean; name: string; avatar_path: string | null; createdAt: string; reactions?: ContentReactionState };
export type CourseReview = { completed?: boolean; id: number; rating: number; body: string; initials: string; reviewedOn: string | null; name?: string | null; avatar_path?: string | null; reactions?: ContentReactionState; replies?: CourseReviewReply[] | null };
export type OwnCourseReview = { id: number; rating: number; body: string; is_published: boolean; comments: {id:string;body:string}[] };
export type DemoCourseDetailData = Omit<DemoCourseData, 'enrolled' | 'saved'> & {
    lessons: { title: string; badge?: 'new' | 'updated' | null; body: string | null; reading_formatted?: boolean; hasVideo?: boolean; hasPracticeScenario?: boolean; sectionTitle?: string | null; topicTitle?: string | null; minutes?: number | null }[];
    certificateEnabled?: boolean;
    presentation?: CoursePresentation;
    overview?: string;
    objectives?: string[];
    outline?: { title: string; topics: string[]; summary?:string }[];
};
export type CoursePracticeSettings = {
    enabled: boolean; questionCount: number; durationMinutes: number; available: number;
    sections: { title: string; available: number; topics: { title: string; available: number }[] }[];
};
export type CourseResourceData = {
    id: number; title: string; section: string; lessonTitle?: string | null; description: string | null;
    kind: 'link' | 'file' | 'reference';
};
export const demoCourseHref = (slug: string) => `/learning/courses/${encodeURIComponent(slug)}`;
export type LearningActivityData = {
    position: number; type: 'lesson' | 'mcq' | 'short_answer' | 'scenario';
    title: string; minutes?: number; completed: boolean;
};
export type LearningModuleData = {
    position: number; title: string; summary: string; minutes: number;
    activities: LearningActivityData[]; completed: number; done: boolean;
};
export type LearningPathData = {
    slug: string; level: string; title: string; summary: string; introduction: string;
    objectives: string[]; moduleCount: number; practiceCount: number;
    minutes: number; saved: boolean; completedModules: number;
    modules: LearningModuleData[];
};
export type LearningActivityDetail = {
    position: number; type: LearningActivityData['type']; title: string;
    content: string; completed: boolean; response: string | null;
    payload: { options: string[] } | null;
};
export type LearningQuestionData = {
    position: number; total: number; prompt: string; choices: Record<string,string>;
    selected: string | null; isCorrect: boolean | null; explanation: string | null;
};
export const learningPathHref = (slug: string) => `/learning/${slug}`;
export const learningActivityHref = (slug: string, module: number, activity: number) =>
    `${learningPathHref(slug)}/modules/${module}/activities/${activity}`;

export type CourseLessonSummary = { position: number; badge?: 'new' | 'updated' | null; title: string; completed: boolean; hasVideo?: boolean; readMinutes?: number | null; moduleId?: string | null; moduleTitle?: string | null; readingHeadings?: string[]; readingTitle?: string | null };
/** Why the percentage went down after a course update. */
export type ProgressReasonData = { added: number; addedAt: string | null; removed: number; finished: number };
export type CourseLessonProgress = { lessons: CourseLessonSummary[]; completed: number; total: number; percent: number; next: number; reason?: ProgressReasonData | null };
export type EnrolledCourse = Omit<DemoCourseData, 'enrolled'> & Omit<CourseLessonProgress, 'lessons'> & { news?: { newLessons: number; updatedLessons: number } | null; eligible: boolean; certificate: string | null };
export type CourseCertificate = { reference: string; memberName: string; courseTitle: string; issuedAt: string };
export type TakeawayKey = 'takeaway' | 'example' | 'application';
export type TakeawayType = string;
export type TakeawayRow = { type: TakeawayType; topic?: string | null; remember: string };
export type GlossaryEntry = { term: string; meaning: string };
export type CourseLesson = CourseLessonSummary & { glossary?: GlossaryEntry[]; takeaway_rows?: TakeawayRow[]; reading_formatted?: boolean; image_url?: string | null; practice_scenario?: {question:string} | null; takeaway_order?: TakeawayKey[]; lesson_type?: 'reading'|'video'|'mixed'; reading_sections?: {heading:string;body:string}[]; learning_outcome?: string | null; reading_heading?: string | null; read_minutes?: number | null; video_seconds?: number | null; transcript?: string | null; key: string; body: string; video_url?: string | null; takeaway?: string | null; when_to_apply?: string | null; example?: string | null; application?: string | null; references?: string | null; faq?: { question: string; answer: string }[] };
export const courseLearningRoot = (url: string) => url.startsWith('/dashboard/learning') ? '/dashboard/learning' : '/learning';
export const courseLessonHref = (root: string, slug: string, position: number) => `${root}/courses/${encodeURIComponent(slug)}/lessons/${position}`;
