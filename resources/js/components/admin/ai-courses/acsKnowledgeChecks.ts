import {
    isChoiceQuestion,
    questionTypeLabel,
    questionTypeOptions,
} from '@/components/learning/questionAnswerTypes';
import type {
    AcsFormOptions,
    AcsKnowledgeCheck,
    AcsOption,
} from '@/types/ai-courses';
import { acsOptions } from './AcsField';

export const acsLetters = ['A', 'B', 'C', 'D'] as const;
export type AcsLetter = (typeof acsLetters)[number];
export type AcsOptionMap = Record<AcsLetter, string>;

/** Editor row in the snake_case shape of the `lessons.content` body (contract round 2). */
export interface AcsKnowledgeCheckForm {
    kind: string;
    difficulty: string;
    question_type: string;
    prompt: string;
    scenario_text: string;
    options: AcsOptionMap;
    correct_option: string;
    explanation: string;
    /** Written by AI and kept through edits; cleared when the options no longer match. */
    option_explanations?: Partial<AcsOptionMap>;
    revisit_section_order?: number;
}

export const acsBlankOptions = (): AcsOptionMap => ({
    A: '',
    B: '',
    C: '',
    D: '',
});
const trueFalse = (): AcsOptionMap => ({ A: 'True', B: 'False', C: '', D: '' });

/** Question types that use the A–D option fields (true_false uses fixed True / False). */
export const acsUsesOptionFields = (type: string) =>
    isChoiceQuestion(type) && type !== 'true_false';

/** Options for the type: fixed for true_false, kept for choice types, empty otherwise. */
export function acsOptionsForType(
    type: string,
    previous: AcsOptionMap,
    previousType: string,
): AcsOptionMap {
    if (type === 'true_false') return trueFalse();
    if (!isChoiceQuestion(type)) return acsBlankOptions();
    return acsUsesOptionFields(previousType)
        ? { ...previous }
        : acsBlankOptions();
}

/** Select lists for the editor. Backend lists win; these fallbacks keep the form usable. */
export function acsQuestionChoices(options: AcsFormOptions | undefined) {
    return {
        kinds: options?.questionKinds?.length
            ? options.questionKinds
            : [
                  { value: 'question', label: 'Question' },
                  { value: 'scenario', label: 'Scenario-based question' },
              ],
        difficulties: acsOptions(options?.difficulties, [
            'Easy',
            'Moderate',
            'Hard',
        ]),
        types: options?.questionTypes?.length
            ? options.questionTypes
            : questionTypeOptions.map(({ value, label }) => ({ value, label })),
    };
}

export const acsQuestionTypeLabel = (
    type: string,
    types: AcsOption[] | undefined,
) =>
    types?.find((option) => option.value === type)?.label ??
    questionTypeLabel(type);

export function acsNewKnowledgeCheck(
    types: AcsOption[],
): AcsKnowledgeCheckForm {
    const type = types[0]?.value ?? 'single_choice';
    return {
        kind: 'question',
        difficulty: 'Moderate',
        question_type: type,
        prompt: '',
        scenario_text: '',
        options: acsOptionsForType(type, acsBlankOptions(), ''),
        correct_option: '',
        explanation: '',
    };
}

export const acsKnowledgeCheckForm = (
    check: AcsKnowledgeCheck,
): AcsKnowledgeCheckForm => ({
    kind: check.kind,
    difficulty: check.difficulty,
    question_type: check.questionType,
    prompt: check.prompt,
    scenario_text: check.scenarioText ?? '',
    options: {
        ...acsBlankOptions(),
        ...check.options,
        ...(check.questionType === 'true_false' ? trueFalse() : {}),
    },
    correct_option: check.correctOption,
    explanation: check.explanation ?? '',
    option_explanations: check.optionExplanations,
    revisit_section_order: check.revisitSectionOrder,
});

/** Body row: trims text, clears scenario text for plain questions and unused options. */
export function acsKnowledgeCheckPayload(check: AcsKnowledgeCheckForm) {
    const type = check.question_type;
    const options = acsOptionsForType(type, check.options, type);
    const correct = check.correct_option.trim();
    return {
        kind: check.kind,
        difficulty: check.difficulty,
        question_type: type,
        prompt: check.prompt.trim(),
        scenario_text:
            check.kind === 'scenario' ? check.scenario_text.trim() : '',
        options: {
            A: options.A.trim(),
            B: options.B.trim(),
            C: options.C.trim(),
            D: options.D.trim(),
        },
        correct_option:
            type === 'fill_blank'
                ? correct
                      .split(/\r?\n/)
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .join('\n')
                : correct,
        explanation: check.explanation.trim(),
        ...(isChoiceQuestion(type) && check.option_explanations
            ? { option_explanations: check.option_explanations }
            : {}),
        ...(check.revisit_section_order
            ? { revisit_section_order: check.revisit_section_order }
            : {}),
    };
}
