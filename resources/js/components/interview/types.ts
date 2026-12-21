import { applicationUrl } from '@/lib/application-url';
export type InterviewShell = import('@/types/dashboard').DashboardShellData;
export type QuestionType = string;
export type InterviewQuestion = { id: string; type: QuestionType; type_label?: string; text: string; topic?: string; difficulty?: string; bucket?: string };
export type InterviewSession = { id: number; industry: string; role: string; experience: string; profession?: string | null; requestedExperience?: string | null; industryLabel?: string; experienceLabel?: string; roleLabel?: string; count: number; mode: 'type' | 'speak' | 'both'; status: string; createdAt: string; serverNow: string; deadlineAt: string; durationSeconds: number; remainingSeconds: number };
export type Evaluation = { score: number; summary: string; criteria: Record<'relevance' | 'accuracy' | 'reasoning' | 'communication', {points: number; evidence: string}>; strengths: string[]; improvements: string[]; suggested_answer: string };
export type InterviewAiOffer = { credit_rate: number; max_credits: number };
export type InterviewAiReceipt = { request_id: string; status: string; credits_charged?: number; code?: string; result?: Evaluation };
export type InterviewAnswer = { id?: number; revision?: string; ai_review?: InterviewAiReceipt | null; position: number; answer: string | null; mode: string | null; status: 'submitted' | 'pending' | 'evaluated' | 'failed' | 'skipped'; score: number | null; evaluation: Evaluation | null };
export type InterviewHistory = { id: number; industry: string; role: string; question_count: number; profession?: string | null; experience?: string; requested_experience?: string | null; minutes_per_question?: number; answered_count?: number; overall_score: number | string | null; status?: string; completed_at: string | null; created_at?: string };
export const questionModeHint = (supported: boolean, secure: boolean) => !secure
    ? 'Microphone access requires HTTPS or localhost. You can still type an answer.'
    : !supported ? 'Dictation is unavailable in this browser. You can still type an answer.'
    : 'Dictate with your browser, then review the editable transcript. PMwaypoint saves submitted text, not audio.';
export const interviewBase = '/interview-preparation';
export const resultsUrl = (id: number) => `${interviewBase}/results/${id}`;
export const practiceUrl = (id: number) => `${interviewBase}/sessions/${id}`;
export const dateLabel = (date: string | null) => date ? new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
export const scoreLabel = (score: number | string | null) => score === null ? '—' : Number(score).toFixed(1);

/** CSRF-protected JSON actions avoid reloading the dashboard or all Inertia props. */
export async function interviewApi<T>(url: string, method = 'GET', payload?: unknown): Promise<T> {
    const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
    const response = await fetch(applicationUrl(url), {
        method, credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    });
    const data: unknown = await response.json().catch(() => ({}));
    if (!response.ok) {
        const obj = data as { message?: string; errors?: Record<string, string[]> };
        throw new Error(Object.values(obj.errors ?? {})[0]?.[0] ?? obj.message ?? 'Something went wrong. Please try again.');
    }
    return data as T;
}

export type InterviewPracticeConfig = {
    minutes_per_question: number;
    allow_new_sessions: boolean;
    allow_job_description: boolean;
    hero_title: string;
    hero_description: string;
    mix_labels: Record<'recommended' | 'common' | 'focus', string>;
    recommended_common_percent: number;
    focus_percent: number;
    focus_common_percent: number;
    role_profiles: { role: string; profession: string; focus: string[] }[];
};
