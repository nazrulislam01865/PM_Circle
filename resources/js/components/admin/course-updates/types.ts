/** Shapes of CourseChanges and CourseUpdatePresenter, shared by AI courses and Course library courses. */
export type ChangeKind = 'new' | 'updated' | 'small' | 'pictures' | 'removed' | 'same';
export type ChangePart = { label: string; kind: ChangeKind; before: string; after: string };
export type LessonChange = {
    uid: string | null; title: string; section: string; position: number | null; moved: boolean; kind: ChangeKind;
    parts: ChangePart[]; newSections: string[]; updatedSections: string[];
};
export type ChangeCounts = { new: number; updated: number; small: number; pictures: number; removed: number; moved: number };
export type FieldChange = ChangePart & { key: string };

/** What stays once someone has joined. Only a super admin may change it. */
export type LockedDetails = { title: string; category: string | null; level: string | null; language: string; plan: string | null; learners: number; canChange: boolean };
export type UpdateLimits = {
    locked: LockedDetails | null; applies: boolean; learners: number; category: string | null; originalLessons: number; removedLessons: number; removable: number;
    goals: { text: string; kept: boolean }[]; blockers: { code: string; message: string }[]; needsAi: boolean;
};
export type CourseUpdatePlan = {
    version: number; nextVersion: number; fields: FieldChange[]; lessons: LessonChange[]; counts: ChangeCounts; total: number;
    notifyDefault: boolean; limits: UpdateLimits; mayOverride: boolean;
};

export type UpdateCourse = {
    id: number; title: string; version: number; live: boolean; learners: number; editHref: string; workspaceHref: string | null;
    reviewHref: string; historyHref: string; learnerHref: string | null;
};

export const count = (total: number, one: string, many = `${one}s`) => `${total.toLocaleString('en-US')} ${total === 1 ? one : many}`;
