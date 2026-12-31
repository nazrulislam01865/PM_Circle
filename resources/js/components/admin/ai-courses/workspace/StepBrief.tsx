import { useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import {
    AcsFields,
    AcsForm,
    AcsInput,
    AcsSelect,
    AcsTextarea,
    acsLevels,
    acsOptions,
    acsTiers,
} from '../AcsField';
import { AcsApprovalWarning } from '../AcsLessonEditor';
import { AcsActions, AcsButton, AcsCard } from '../AcsPrimitives';
import { AcsTagInput } from '../AcsTagInput';
import { useAcsToast } from '../AcsToast';
import { acsUrl } from '../routes';
import { LockedNote, LockedTag, PLAN_RANK } from '../../course-updates/LockedNote';
import { BriefSummary } from './BriefSummary';
import { stay, type WorkspaceStepProps } from './types';

/** Step 1: course information (editors) or a read-only brief (reviewers). */
export function StepBrief({
    draft,
    permissions,
    options,
    resetWarning,
}: WorkspaceStepProps) {
    const toast = useAcsToast();
    const form = useForm({
        title: draft.title,
        topic: draft.topic,
        tier: draft.tier as string,
        level: draft.level as string,
        audience: draft.audience,
        blurb: draft.blurb,
        tags: draft.brief.tags,
    });

    const locked = draft.update?.limits.locked;
    const [unlocked, setUnlocked] = useState(false);
    const hold = !!locked && !unlocked;
    const planRank: Record<string, number> = { Free: PLAN_RANK.free, Plus: PLAN_RANK.paid, Premium: PLAN_RANK.pro };

    if (!permissions.canEdit) {
        return (
            <AcsCard title="Course brief">
                <p>{draft.blurb}</p>
                <p>{draft.audience}</p>
                <p>
                    {draft.topic} · {draft.level} · {draft.tier}
                </p>
                <BriefSummary brief={draft.brief} />
            </AcsCard>
        );
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const { tags, ...fields } = form.data;
        if (Object.values(fields).some((value) => !value.trim())) {
            toast('Complete the required course fields.', 'error');
            return;
        }
        form.transform(() => ({
            ...Object.fromEntries(
                Object.entries(fields).map(([key, value]) => [
                    key,
                    value.trim(),
                ]),
            ),
            tags,
        }));
        form.put(acsUrl.brief(draft.id), stay);
    }

    return (
        <AcsCard title="1. Course brief">
            <AcsForm onSubmit={submit}>
                {resetWarning && (
                    <AcsApprovalWarning>{resetWarning}</AcsApprovalWarning>
                )}
                {locked && <LockedNote locked={locked} unlocked={unlocked} onUnlock={() => setUnlocked(true)} />}
                <AcsFields>
                    <AcsInput
                        readOnly={hold}
                        label={<>Course title{hold && <LockedTag />}</>}
                        name="title"
                        required
                        value={form.data.title}
                        onChange={(event) =>
                            form.setData('title', event.target.value)
                        }
                    />
                    <AcsInput
                        label="Topic"
                        name="topic"
                        required
                        list="acs-topic-options"
                        value={form.data.topic}
                        onChange={(event) =>
                            form.setData('topic', event.target.value)
                        }
                    />
                    <AcsSelect
                        label="Access plan"
                        name="tier"
                        options={acsOptions(options.tiers, acsTiers).filter((option) => !hold || !locked?.plan || planRank[option.value] <= PLAN_RANK[locked.plan])}
                        value={form.data.tier}
                        onChange={(event) =>
                            form.setData('tier', event.target.value)
                        }
                    />
                    <AcsSelect
                        label={<>Level{hold && <LockedTag />}</>}
                        name="level"
                        disabled={hold}
                        options={acsOptions(options.levels, acsLevels)}
                        value={form.data.level}
                        onChange={(event) =>
                            form.setData('level', event.target.value)
                        }
                    />
                    <AcsInput
                        label="Who this course is for"
                        name="audience"
                        required
                        value={form.data.audience}
                        onChange={(event) =>
                            form.setData('audience', event.target.value)
                        }
                    />
                </AcsFields>
                <datalist id="acs-topic-options">
                    {options.topics.map((topic) => (
                        <option key={topic.value} value={topic.label} />
                    ))}
                </datalist>
                <AcsTextarea
                    label="Catalogue description"
                    name="blurb"
                    required
                    value={form.data.blurb}
                    onChange={(event) =>
                        form.setData('blurb', event.target.value)
                    }
                />
                <AcsTagInput
                    label="Suggested tags (optional)"
                    hint="Press Enter or comma after each tag. They help people find the course."
                    value={form.data.tags}
                    suggestions={options.tags}
                    error={form.errors.tags}
                    onChange={(tags) => form.setData('tags', tags)}
                />
                <AcsActions>
                    <AcsButton
                        type="submit"
                        variant="primary"
                        disabled={form.processing}
                    >
                        Save course information
                    </AcsButton>
                </AcsActions>
            </AcsForm>
            <BriefSummary brief={draft.brief} />
        </AcsCard>
    );
}
