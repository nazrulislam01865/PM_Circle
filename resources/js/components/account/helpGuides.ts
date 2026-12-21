import defaultGuideCopy from '../../data/help-guides.json' with { type: 'json' };

export type GuideCopy = typeof defaultGuideCopy;
type Topic = keyof GuideCopy;
// Stable deep links and visibility gates belong to the application. Editors change only visible text.
function guideGroups(copy: GuideCopy) {
    return (Object.keys(defaultGuideCopy) as Topic[]).map(id => {
        const section = copy[id];
        return { id, name: section.title, articles: ([1, 2, 3] as const).map(i => ({
            id: String(i), title: section[`guide${i}Title`], quickAnswer: section[`guide${i}QuickAnswer`],
            steps: ([1, 2, 3] as const).map(n => section[`guide${i}Step${n}`])
        })) };
    });
}
export const helpGuides = guideGroups(defaultGuideCopy);

/** Search approved guide text in the browser. Private search terms never leave the page. */
export function visibleHelpGuides(profileResumeImportsVisible = false, copy: GuideCopy = defaultGuideCopy) {
    return guideGroups(copy).map(group => ({ ...group, articles: group.articles.filter(article => profileResumeImportsVisible || group.id !== "ai" || article.id !== "1") }));
}

export function searchHelpGuides(query: string, profileResumeImportsVisible = false, copy: GuideCopy = defaultGuideCopy) {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return visibleHelpGuides(profileResumeImportsVisible, copy).map(group => ({ ...group, articles: group.articles.filter(article =>
        words.every(word => `${group.name} ${article.title} ${article.steps.join(' ')}`.toLowerCase().includes(word)))
    })).filter(group => group.articles.length > 0);
}
