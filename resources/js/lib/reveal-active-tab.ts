/** Section tabs swipe sideways on phones, so bring the current one into view after each page change. */
const strips = '.tabs, .side-nav, .co-nav, .career-nav, .pm-feed-scope-tabs';
const current = ':scope > :is([aria-current="page"], [aria-selected="true"], .active)';

export function revealActiveTab(): void {
    for (const strip of document.querySelectorAll<HTMLElement>(strips)) {
        const tab = strip.querySelector<HTMLElement>(current);
        if (!tab || strip.scrollWidth <= strip.clientWidth) continue;
        const box = strip.getBoundingClientRect();
        const item = tab.getBoundingClientRect();
        if (item.left >= box.left && item.right <= box.right) continue;
        // Only the strip moves. scrollIntoView would also scroll the page.
        strip.scrollLeft += item.left - box.left - (box.width - item.width) / 2;
    }
}

/** Pages load their own code, so look again while the new page is still appearing. */
export function revealActiveTabSoon(): void {
    for (const delay of [100, 500, 1500]) window.setTimeout(revealActiveTab, delay);
}
