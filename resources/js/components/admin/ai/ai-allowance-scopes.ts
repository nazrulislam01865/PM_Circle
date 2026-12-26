/** The main selector is organized by member-facing product area, not provider operations.
 *  API keys and all persisted policies are kept distinct and immutable. */
export const allowanceModules = [
    { code: 'all', label: 'All AI features combined', description: 'One total per member across all member-facing AI features.' },
    { code: 'daily_challenge_review', label: 'Daily Challenge Answer Review', description: 'Automatic AI assessment of the first submitted answer. Discussion replies do not consume this allowance.' },
    { code: 'group:course', label: 'Course', description: 'One shared limit for Find Your Starting Point and the Course AI Assistant.' },
    { code: 'group:pmp', label: 'Exam Simulator', description: 'One shared limit for PMP question explanations and follow-up tutoring.' },
    { code: 'group:resume', label: 'Resume Builder', description: 'One shared limit for résumé analysis, writing suggestions and extraction.' },
    { code: 'interview_answer_review', label: 'Interview Preparation', description: 'AI review of submitted interview answers.' },
    { code: 'ask_ai', label: 'Ask AI', description: 'General Ask AI conversations. Older lesson-scoped Ask AI records also count toward the existing Ask AI operation limit and the Course total.' },
] as const;

// The retired standard scenario operations may have historical or explicitly
// configured policy records; retain their combined and exact keys under Advanced.
export const allowanceLegacyLabels: Record<string,string> = {
    'group:scenario': 'Standard scenario reviews (legacy combined)',
    scenario_review: 'Scenario review (legacy)',
    scenario_comment_review: 'Scenario comment review (legacy)',
};

export function allowanceScopeChoices(features: readonly string[]) {
    const modules = allowanceModules.filter(module => features.includes(module.code));
    const primary = new Set<string>(modules.map(module => module.code));
    return { modules, operations: features.filter(feature => !primary.has(feature)) };
}
