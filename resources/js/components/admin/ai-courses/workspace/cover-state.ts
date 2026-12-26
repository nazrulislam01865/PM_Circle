import type { AcsCourseCover } from '@/types/ai-courses';

export const coverPending = (cover?: AcsCourseCover) =>
    cover?.status === 'queued' || cover?.status === 'running';

export const coverReady = (cover?: AcsCourseCover) =>
    cover?.status === 'ready' && !!cover.previewUrl && !!cover.version;

export const coverBlocksRelease = (cover?: AcsCourseCover) =>
    !!cover?.required && !coverReady(cover);

export function coverAction(cover: AcsCourseCover): 'generate' | 'retry' | 'regenerate' | null {
    if (!cover.enabled || !cover.canGenerate || !cover.generateUrl) return null;
    switch (cover.status) {
        case 'missing': return 'generate';
        case 'failed': return 'retry';
        case 'ready':
        case 'stale': return 'regenerate';
        default: return null;
    }
}
