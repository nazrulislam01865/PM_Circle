/** Locate explicit worked examples without changing the canonical reading text or offsets. */
export function workedExampleRanges(body: string, sections: { heading: string; body: string }[] = [], plain: (text:string)=>string = text=>text) {
    const heading = /^worked\s+example(?:\s*[:\u2013\u2014-].*)?$/i;
    const ranges: { start: number; end: number; headingEnd?: number }[] = [];
    if (sections.length) {
        // Only use structured offsets if they match the exact text persisted by the editor.
        if (sections.map(section => `${section.heading}\n${section.body}`).join('\n\n') !== body) return ranges;
        let start = 0;
        for (const section of sections) {
            const headingEnd = start + Array.from(section.heading).length;
            const end = headingEnd + 1 + Array.from(section.body).length;
            if (heading.test(plain(section.heading).trim())) ranges.push({ start, end });
            start = end + 2;
        }
        return ranges;
    }
    // Legacy readings can have a standalone Worked example heading. A following
    // explicit Markdown heading terminates the example; otherwise it ends at EOF.
    const lines = body.split('\n');
    const chars = Array.from(body);
    let offset = 0;
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const title = plain(line).trim().replace(/^#{1,6}\s+/, '');
        const length = Array.from(line).length;
        if (heading.test(title) && i + 1 < lines.length) {
            let end = offset + length;
            let j = i + 1;
            for (; j < lines.length && !/^#{1,6}\s+/.test(lines[j]) && !heading.test(plain(lines[j]).trim()); j++) end += 1 + Array.from(lines[j]).length;
            // Keep section separators outside the coloured box where possible.
            while (end > offset + length && chars[end - 1] === '\n') end--;
            if (end > offset + length) ranges.push({ start: offset, end, headingEnd: offset + length });
        }
        offset += length + 1;
    }
    return ranges;
}

/** Media may sit between reading passages; exclude it from canonical annotation offsets. */
export function readingRangeText(range: Range, media: HTMLElement | null): string {
    // A drawn table or chart repeats words of its hidden source text, so only the source is counted.
    const figures = Array.from(media?.closest('.pm-lesson-reading-text')?.querySelectorAll('[data-reading-figure]') ?? readingRoot(range)?.querySelectorAll('[data-reading-figure]') ?? []);
    const skipped = [...figures, ...(media ? [media] : [])].filter((node) => range.intersectsNode(node))
        .sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
    // Callers only pass ranges whose endpoints are outside the skipped nodes.
    let text = '';
    const rest = range.cloneRange();
    for (const node of skipped) {
        const before = rest.cloneRange();
        before.setEndBefore(node);
        text += before.toString();
        rest.setStartAfter(node);
    }
    return text + rest.toString();
}

function readingRoot(range: Range): Element | null {
    const node = range.commonAncestorContainer;
    return (node?.nodeType === 1 ? (node as Element) : node?.parentElement)?.closest('.pm-lesson-reading-text') ?? null;
}
