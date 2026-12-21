const paths = {
    close: 'M5 5l14 14 M19 5L5 19',
    home: 'M3 10l9-7 9 7v10H3z M9 20v-7h6v7',
    challenge: 'M12 2l-7 12h7l-1 8 8-13h-7z',
    news: 'M4 3h14v17H4z M7 7h8 M7 11h8 M7 15h5 M18 7h3v13h-3',
    community: 'M16 21v-3a4 4 0 00-4-4H8a4 4 0 00-4 4v3 M10 11a4 4 0 100-8 4 4 0 000 8 M17 4a4 4 0 010 8 M20 21v-3a4 4 0 00-3-4',
    book: 'M3 4h7l2 2 2-2h7v16h-7l-2 2-2-2H3z',
    spark: 'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',
    growth: 'M3 20h18 M6 16l5-5 4 3 6-9 M15 5h6v6',
    grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    comment: 'M3 4h18v13H9l-6 4z',
    more: 'M4 6h16 M4 12h16 M4 18h16',
} as const;

export function GrowthMobileIcon({ name, className = 'ico' }: { name: keyof typeof paths; className?: string }) {
    return <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={paths[name]} /></svg>;
}
