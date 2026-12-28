import type { AcsJob } from '@/types/ai-courses';

/** Typical seconds for one AI answer; only used to move the bar gently between two finished steps. */
const typical = 35;

/**
 * Finished steps are exact. Inside the current step the bar slows down as it nears the next one,
 * so it always moves but never claims a step that has not finished.
 */
export function jobProgress(job: AcsJob, waited = 0) {
    const state = job.progress ?? {
        done: 0,
        total: 1,
        elapsed: 0,
        current: null,
    };
    const { done, total, current } = state;
    const running = job.status === 'running';
    const seconds = running ? Math.max(0, state.elapsed + waited) : 0;
    const part = running ? 0.9 * (1 - Math.exp(-seconds / typical)) : 0;
    const lessons = job.step === 'lessons' && job.lessonId === null;
    // Every lesson is saved; the same job is now writing the course page text.
    const finishing = lessons && running && done >= total;
    const percent = finishing
        ? 97
        : Math.min(96, Math.round(((done + part) / Math.max(1, total)) * 100));
    const title = !running
        ? 'Waiting to start'
        : job.step === 'outline'
          ? 'Creating the lesson plan'
          : job.step === 'details'
            ? 'Writing the course page details'
            : finishing
              ? 'Finishing the course page details'
              : 'Writing lesson content';
    const detail = !running
        ? 'It starts as soon as the queue worker is free.'
        : finishing
          ? `All ${total} lessons are written.`
          : lessons
            ? `${done} of ${total} lessons done${current ? ` · Now writing: ${current}` : ''}`
            : current
              ? `Now writing: ${current}`
              : job.step === 'outline'
                ? 'Planning lessons, tags, course Q&A and module summaries.'
                : 'Filling only the fields that are still blank.';
    return { percent, title, detail };
}
