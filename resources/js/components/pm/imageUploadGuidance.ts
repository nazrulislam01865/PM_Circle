/** Display guidance, not fixed pixel validation. Existing file limits remain authoritative. */
export const imageUploadGuidance = {
    courseCover: 'Recommended 1600 × 1000 px (16:10). Public banner uses 2:1; keep important content centered. Other proportional sizes are accepted.',
    lesson: 'Recommended 1600 × 900 px (16:9). Other ratios and resolutions are accepted; the full image is displayed.',
    icon: 'Recommended 256 × 256 px (1:1); transparent PNG works best. Other proportional sizes are accepted.',
    favicon: 'Recommended 128 × 128 px (1:1); any supported square size is accepted.',
    logo: 'Recommended horizontal logo, e.g. 800 × 240 px (10:3). Native logo ratios are accepted; transparent background recommended.',
    card: 'Recommended 1200 × 600 px (2:1). Other proportional sizes are accepted.',
    hero: 'Recommended 1600 × 900 px (16:9); responsive display crops the image. Keep important content centered.',
    trendThumbnail: 'Recommended 1200 × 750 px (8:5); mobile may crop to 16:9.',
    trendHero: 'Recommended 1600 × 800 px (2:1); other proportional sizes are accepted.',
    trendChart: 'Recommended 1600 × 308 px (about 5.2:1); other sizes are accepted.',
    eventCover: 'Recommended 1488 × 600 px (2.48:1); other proportional sizes are accepted.',
    eventMap: 'Recommended 1550 × 500 px (3.1:1); other proportional sizes are accepted.',
    avatar: 'Recommended 400 × 400 px (1:1). Other resolutions can be cropped to fit.',
    profileCover: 'Recommended 1590 × 300 px (5.3:1). Other resolutions can be cropped to fit.',
    badge: 'Recommended 512 × 512 px (1:1); other proportional sizes are accepted.',
    flexibleShort: 'Any image ratio',
    flexible: 'Any aspect ratio and supported resolution accepted; no fixed dimensions required.',
} as const;
export type ImageUploadKind = keyof typeof imageUploadGuidance;
