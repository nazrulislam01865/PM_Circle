/** Compare with the persisted server response, not Inertia's submitted defaults.
 * AI routing is saved independently in ConnectionPanel.
 */
export function settingsMatch(current: object, persisted: object): boolean {
    const snapshot = (value: object) => Object.entries(value)
        .filter(([key]) => key !== 'ai_provider')
        .sort(([a], [b]) => a.localeCompare(b));
    return JSON.stringify(snapshot(current)) === JSON.stringify(snapshot(persisted));
}
