import type { ReactNode } from 'react';
import type {
    AcsConnection,
    AcsDraft,
    AcsFormOptions,
    AcsPermissions,
    AcsRelease,
    AcsSettings,
} from '@/types/ai-courses';

/** Props shared by the five workspace step panels. */
export interface WorkspaceStepProps {
    draft: AcsDraft;
    permissions: AcsPermissions;
    settings: AcsSettings;
    connection: AcsConnection;
    releases: AcsRelease[];
    options: AcsFormOptions;
    /** Warning shown in editors when a save would reset a review or approval; null when it would not. */
    resetWarning: string | null;
    /** True while a generation job is queued or running. */
    jobActive: boolean;
    /** Revision successfully loaded in the workspace cover preview. */
    previewedCover?: string | null;
    /** The cover panel, passed to the review so it is checked as one of its steps. */
    coverPanel?: ReactNode;
}

/** Inertia options for in-place workspace actions. */
export const stay = { preserveScroll: true, preserveState: true } as const;
