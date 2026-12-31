import { applicationUrl } from '@/lib/application-url';

/** Logical admin paths for AI course authoring (see CONTRACT-ai-courses.md). */
export const acsBase = '/admin/learning/ai-courses';

export const acsPaths = {
    overview: acsBase,
    index: `${acsBase}/all`,
    create: `${acsBase}/create`,
    review: `${acsBase}/review`,
    releases: `${acsBase}/releases`,
    analytics: `${acsBase}/analytics`,
    guide: `${acsBase}/guide`,
    workspace: (draft: number, step?: number) =>
        `${acsBase}/${draft}${step ? `/${step}` : ''}`,
};

/** Write endpoints. Every value is already mapped through applicationUrl(). */
export const acsUrl = {
    store: () => applicationUrl(acsBase),
    archiveRelease: (release: number) =>
        applicationUrl(`${acsBase}/releases/${release}/archive`),
    brief: (draft: number) => applicationUrl(`${acsBase}/${draft}/brief`),
    details: (draft: number) => applicationUrl(`${acsBase}/${draft}/details`),
    outline: (draft: number) => applicationUrl(`${acsBase}/${draft}/outline`),
    lessons: (draft: number) => applicationUrl(`${acsBase}/${draft}/lessons`),
    lesson: (draft: number, lesson: number) =>
        applicationUrl(`${acsBase}/${draft}/lessons/${lesson}`),
    lessonMove: (draft: number, lesson: number) =>
        applicationUrl(`${acsBase}/${draft}/lessons/${lesson}/move`),
    lessonContent: (draft: number, lesson: number) =>
        applicationUrl(`${acsBase}/${draft}/lessons/${lesson}/content`),
    lessonAiEdit: (draft: number, lesson: number) =>
        applicationUrl(`${acsBase}/${draft}/lessons/${lesson}/ai-edit`),
    lessonPicture: (draft: number, lesson: number) =>
        applicationUrl(`${acsBase}/${draft}/lessons/${lesson}/picture`),
    lessonPictureVersion: (draft: number, lesson: number) =>
        applicationUrl(`${acsBase}/${draft}/lessons/${lesson}/picture/version`),
    pictures: (draft: number) => applicationUrl(`${acsBase}/${draft}/pictures`),
    coverDecision: (draft: number) => applicationUrl(`${acsBase}/${draft}/cover/decision`),
    lessonVisuals: (draft: number, lesson: number) =>
        applicationUrl(`${acsBase}/${draft}/lessons/${lesson}/visuals`),
    lessonReview: (draft: number, lesson: number) =>
        applicationUrl(`${acsBase}/${draft}/lessons/${lesson}/review`),
    drafts: (draft: number) => applicationUrl(`${acsBase}/${draft}/drafts`),
    checks: (draft: number) => applicationUrl(`${acsBase}/${draft}/checks`),
    submit: (draft: number) => applicationUrl(`${acsBase}/${draft}/submit`),
    approve: (draft: number) => applicationUrl(`${acsBase}/${draft}/approve`),
    publish: (draft: number) => applicationUrl(`${acsBase}/${draft}/publish`),
    discardChanges: (draft: number) => applicationUrl(`${acsBase}/${draft}/changes/discard`),
    saveAsNew: (draft: number) => applicationUrl(`${acsBase}/${draft}/new-course`),
    reopen: (draft: number) => applicationUrl(`${acsBase}/${draft}/reopen`),
    destroy: (draft: number) => applicationUrl(`${acsBase}/${draft}`),
};
