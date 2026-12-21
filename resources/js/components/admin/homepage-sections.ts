/** Public homepage order, shared with the admin sidebar. */
export const homepageSections = [
    { key: 'hero', name: 'Homepage banner', detail: 'Main banner copy, portrait and Explore button; live cards stay module-owned' },
    { key: 'activity', name: 'Activity counts', detail: 'Labels beside the actual activity totals' },
    { key: 'scenario', name: 'Daily Challenge', detail: 'Section copy, practice steps and fallback image for published challenges' },
    { key: 'trends', name: 'News & Insights', detail: 'Section intro, destination and preview image when a story lacks a cover' },
    { key: 'resume', name: 'AI Resume Builder', detail: 'Introduction, actions, preview artwork and example' },
    { key: 'ai_features', name: 'AI Interview Prep', detail: 'Introduction, actions, preview artwork and coaching example' },
    { key: 'courses', name: 'Courses', detail: 'Section copy, course actions and published course limit' },
    { key: 'community_intro', name: 'Grow together', detail: 'Heading, description and link above the community feed' },
    { key: 'community', name: 'Community feed', detail: 'Preview image, empty state and number of published posts' },
    { key: 'members', name: 'Member avatars', detail: 'Public member avatars in the banner’s latest-insight card' },
    { key: 'habits', name: 'The everyday habit', detail: 'Section copy and habit cards' },
    { key: 'certification', name: 'Exam Simulator', detail: 'Simulator card and expanded offer details when a promotion is active' },
    { key: 'events', name: 'Community events', detail: 'Published upcoming events and actions' },
    { key: 'join', name: 'Final invitation', detail: 'Membership and plan actions at the bottom of the homepage' },
] as const;
export type HomepageSection = (typeof homepageSections)[number]['key'];
export type HomepageSectionVisibility = Record<HomepageSection, boolean>;
