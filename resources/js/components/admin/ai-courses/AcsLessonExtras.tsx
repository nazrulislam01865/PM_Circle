import { Fragment } from 'react';
import {
    selectedLetters,
    toggleLetter,
} from '@/components/learning/questionAnswerTypes';
import type { AcsOption } from '@/types/ai-courses';
import { AcsRichText,
    AcsCheck,
    AcsFields,
    AcsFieldset,
    AcsInput,
    AcsSelect,
    AcsTextarea,
} from './AcsField';
import { AcsActions, AcsButton } from './AcsPrimitives';
import {
    acsLetters,
    acsOptionsForType,
    acsUsesOptionFields,
    type AcsKnowledgeCheckForm,
} from './acsKnowledgeChecks';

/** Field-level validation message under an editor control. */
export function AcsFieldError({ message }: { message?: string }) {
    if (!message) return null;
    return (
        <small className="pm-acs-field-error" role="alert">
            {message}
        </small>
    );
}

type ErrorAt = (key: string) => string | undefined;

/** One knowledge check: kind, difficulty, question type, prompt, options and answer key. */
export function AcsKnowledgeCheckFields({
    index,
    value,
    kinds,
    difficulties,
    types,
    error,
    onChange,
    onRemove,
}: {
    index: number;
    value: AcsKnowledgeCheckForm;
    kinds: AcsOption[];
    difficulties: AcsOption[];
    types: AcsOption[];
    error: ErrorAt;
    onChange: (next: AcsKnowledgeCheckForm) => void;
    onRemove: () => void;
}) {
    const type = value.question_type;
    const id = `kc${index}`;
    const at = (field: string) => error(`knowledge_checks.${index}.${field}`);
    const patch = (next: Partial<AcsKnowledgeCheckForm>) =>
        onChange({ ...value, ...next });
    // Keep an inactive saved type visible rather than silently changing it.
    const typeChoices = types.some((option) => option.value === type)
        ? types
        : [...types, { value: type, label: `${type} (inactive)` }];
    const selected = selectedLetters(value.correct_option);

    return (
        <fieldset>
            <legend>Knowledge check {index + 1}</legend>
            <AcsFields>
                <AcsSelect
                    label="Check type"
                    name={`${id}kind`}
                    options={kinds}
                    value={value.kind}
                    onChange={(event) => patch({ kind: event.target.value })}
                />
                <AcsSelect
                    label="Difficulty"
                    name={`${id}difficulty`}
                    options={difficulties}
                    value={value.difficulty}
                    onChange={(event) =>
                        patch({ difficulty: event.target.value })
                    }
                />
                <AcsSelect
                    label="Question type"
                    name={`${id}type`}
                    options={typeChoices}
                    value={type}
                    onChange={(event) => {
                        const next = event.target.value;
                        patch({
                            question_type: next,
                            options: acsOptionsForType(
                                next,
                                value.options,
                                type,
                            ),
                            correct_option: '',
                            option_explanations: undefined,
                        });
                    }}
                />
            </AcsFields>
            <AcsFieldError message={at('kind') ?? at('difficulty')} />
            <AcsFieldError message={at('question_type')} />
            {value.kind === 'scenario' && (
                <>
                    <AcsRichText
                        label="Scenario"
                        name={`${id}scenario`}
                        maxLength={10000}
                        required
                        value={value.scenario_text}
                        onChange={(event) =>
                            patch({ scenario_text: event.target.value })
                        }
                    />
                    <AcsFieldError message={at('scenario_text')} />
                </>
            )}
            <AcsRichText
                label="Question"
                name={`${id}prompt`}
                maxLength={10000}
                required
                value={value.prompt}
                onChange={(event) => patch({ prompt: event.target.value })}
            />
            <AcsFieldError message={at('prompt')} />
            {acsUsesOptionFields(type) && (
                <>
                    <AcsFields>
                        {acsLetters.map((letter) => (
                            <AcsInput
                                key={letter}
                                label={`Option ${letter}`}
                                name={`${id}option${letter}`}
                                maxLength={10000}
                                required
                                value={value.options[letter]}
                                onChange={(event) =>
                                    patch({
                                        options: {
                                            ...value.options,
                                            [letter]: event.target.value,
                                        },
                                        // The written reason described the old option.
                                        option_explanations: undefined,
                                    })
                                }
                            />
                        ))}
                    </AcsFields>
                    <AcsFieldError
                        message={
                            at('options') ??
                            acsLetters
                                .map((letter) => at(`options.${letter}`))
                                .find(Boolean)
                        }
                    />
                </>
            )}
            {type === 'multiple_choice' ? (
                <AcsFieldset legend="Correct options (select at least two)">
                    {acsLetters.map((letter) => (
                        <AcsCheck
                            key={letter}
                            name={`${id}correct${letter}`}
                            checked={selected.includes(letter)}
                            onChange={() =>
                                patch({
                                    correct_option: toggleLetter(
                                        value.correct_option,
                                        letter,
                                    ),
                                    option_explanations: undefined,
                                })
                            }
                        >
                            Option {letter}
                        </AcsCheck>
                    ))}
                </AcsFieldset>
            ) : type === 'single_choice' || type === 'true_false' ? (
                <AcsSelect
                    label="Correct answer"
                    name={`${id}correct`}
                    required
                    options={[
                        { value: '', label: 'Choose the correct answer' },
                        ...(type === 'true_false'
                            ? [
                                  { value: 'A', label: 'True' },
                                  { value: 'B', label: 'False' },
                              ]
                            : acsLetters.map((letter) => ({
                                  value: letter,
                                  label: `Option ${letter}`,
                              }))),
                    ]}
                    value={value.correct_option}
                    onChange={(event) =>
                        patch({
                            correct_option: event.target.value,
                            option_explanations: undefined,
                        })
                    }
                />
            ) : type === 'numeric' ? (
                <AcsInput
                    label="Correct numeric answer"
                    name={`${id}correct`}
                    inputMode="decimal"
                    maxLength={100}
                    required
                    value={value.correct_option}
                    onChange={(event) =>
                        patch({ correct_option: event.target.value })
                    }
                />
            ) : (
                <AcsTextarea
                    label={
                        type === 'fill_blank'
                            ? 'Accepted answers (one per line)'
                            : 'Sample answer (self-review)'
                    }
                    name={`${id}correct`}
                    maxLength={10000}
                    required
                    value={value.correct_option}
                    onChange={(event) =>
                        patch({ correct_option: event.target.value })
                    }
                />
            )}
            <AcsFieldError message={at('correct_option')} />
            <AcsRichText
                label="Explanation"
                name={`${id}explanation`}
                maxLength={10000}
                value={value.explanation}
                onChange={(event) => patch({ explanation: event.target.value })}
            />
            <AcsFieldError message={at('explanation')} />
            <AcsActions>
                <AcsButton onClick={onRemove}>Remove knowledge check</AcsButton>
            </AcsActions>
        </fieldset>
    );
}

/** Repeating question / answer rows (FAQ) or term / meaning rows (glossary). */
export function AcsPairRows<T extends Record<string, string>>({
    legend,
    rowLegend,
    rows,
    fields,
    errorKey,
    max,
    addLabel,
    removeLabel,
    empty,
    error,
    onChange,
}: {
    legend: string;
    rowLegend: string;
    rows: T[];
    fields: [keyof T & string, string, number][];
    errorKey: string;
    max: number;
    addLabel: string;
    removeLabel: string;
    empty: T;
    error: ErrorAt;
    onChange: (rows: T[]) => void;
}) {
    return (
        <AcsFieldset legend={legend}>
            {rows.map((row, index) => (
                <fieldset key={index}>
                    <legend>
                        {rowLegend} {index + 1}
                    </legend>
                    {fields.map(([field, label, length]) => (
                        <Fragment key={field}>
                            <AcsTextarea
                                label={label}
                                name={`${errorKey}${index}${field}`}
                                rows={2}
                                maxLength={length}
                                required
                                value={row[field]}
                                onChange={(event) =>
                                    onChange(
                                        rows.map((item, j) =>
                                            j === index
                                                ? {
                                                      ...item,
                                                      [field]:
                                                          event.target.value,
                                                  }
                                                : item,
                                        ),
                                    )
                                }
                            />
                            <AcsFieldError
                                message={error(`${errorKey}.${index}.${field}`)}
                            />
                        </Fragment>
                    ))}
                    <AcsActions>
                        <AcsButton
                            onClick={() =>
                                onChange(rows.filter((_, j) => j !== index))
                            }
                        >
                            {removeLabel}
                        </AcsButton>
                    </AcsActions>
                </fieldset>
            ))}
            <AcsFieldError message={error(errorKey)} />
            <AcsActions>
                <AcsButton
                    disabled={rows.length >= max}
                    onClick={() => onChange([...rows, { ...empty }])}
                >
                    {addLabel}
                </AcsButton>
            </AcsActions>
        </AcsFieldset>
    );
}
