export type DiffRun = { text: string; changed: boolean };

const LIMIT = 900;
const tokens = (text: string) => text.match(/\s+|[^\s]+/g) ?? [];
const runs = (list: string[], kept: Set<number>): DiffRun[] => {
    const result: DiffRun[] = [];
    list.forEach((text, index) => {
        const last = result.at(-1);
        // A space belongs to the run it follows, so changed words read as one mark.
        const changed = /^\s+$/.test(text) ? (last?.changed ?? false) && !kept.has(index + 1) : !kept.has(index);
        if (last && last.changed === changed) last.text += text;
        else result.push({ text, changed });
    });
    return result;
};

/** Marks the words that differ between two texts. Very long rewrites are returned unmarked. */
export function wordDiff(before: string, after: string): { before: DiffRun[]; after: DiffRun[] } {
    const a = tokens(before);
    const b = tokens(after);
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    let end = 0;
    while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
    const keptA = new Set<number>();
    const keptB = new Set<number>();
    for (let i = 0; i < start; i++) { keptA.add(i); keptB.add(i); }
    for (let i = 1; i <= end; i++) { keptA.add(a.length - i); keptB.add(b.length - i); }
    const rows = a.length - start - end;
    const columns = b.length - start - end;
    if (rows > LIMIT || columns > LIMIT) return { before: [{ text: before, changed: false }], after: [{ text: after, changed: false }] };
    const width = columns + 1;
    const table = new Uint16Array((rows + 1) * width);
    for (let i = rows - 1; i >= 0; i--) {
        for (let j = columns - 1; j >= 0; j--) {
            table[i * width + j] = a[start + i] === b[start + j]
                ? table[(i + 1) * width + j + 1] + 1
                : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
        }
    }
    for (let i = 0, j = 0; i < rows && j < columns;) {
        if (a[start + i] === b[start + j]) { keptA.add(start + i++); keptB.add(start + j++); }
        else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
        else j++;
    }
    return { before: runs(a, keptA), after: runs(b, keptB) };
}
