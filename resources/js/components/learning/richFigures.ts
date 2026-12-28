/**
 * Figures inside lesson text. Each one is a line (or, for tables, a run of lines) in the saved text:
 *   | Risk | Impact |      then | --- | --- | and one line per row
 *   [chart] Title | Design: 12 h | Build: 30 h
 *   [flow] Title | Stage | Stage
 *   [stat] 40% | What it means | Source
 *   [picture] Description      a suggestion for the author, never shown to learners
 * app/Domain/Learning/AiCourses/CourseRichFigures.php writes the same form.
 */
export type RichFigure =
    | { kind: 'table'; head: string[]; rows: string[][]; length: number }
    | { kind: 'chart'; title: string; bars: { label: string; value: string; share: number }[]; length: 1 }
    | { kind: 'flow'; title: string; steps: string[]; length: 1 }
    | { kind: 'stat'; value: string; label: string; source: string; length: 1 }
    | { kind: 'picture'; text: string; length: 1 };

const separator = /^\|(?:\s*:?-{2,}:?\s*\|)+\s*$/;
const isRow = (line: string | undefined): line is string => !!line && /^\|.*\|\s*$/.test(line);
const cells = (line: string) => line.trim().slice(1, -1).split('|').map((cell) => cell.trim());
const latin = (value: string) => value.replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)));

/** One plain number with an optional unit, such as "12 h", "45%" or "৳12,000". */
function amount(value: string): number | null {
    const found = latin(value).match(/\d[\d,]*(?:\.\d+)?/g);
    return found?.length === 1 && !/[-−–]\s*\d/.test(latin(value)) ? Number(found[0].replaceAll(',', '')) : null;
}

/** The figure that starts at this line, or null when the line is ordinary text. */
export function figureAt(lines: string[], index: number): RichFigure | null {
    const line = lines[index]?.replace(/\r$/, '') ?? '';
    if (line.startsWith('|')) {
        const mark = lines[index + 1]?.replace(/\r$/, '');
        if (!isRow(line) || !isRow(mark) || !separator.test(mark)) return null;
        const head = cells(line);
        const rows: string[][] = [];
        for (let i = index + 2; i < lines.length && isRow(lines[i].replace(/\r$/, '')); i++) {
            const row = cells(lines[i].replace(/\r$/, ''));
            rows.push(head.map((_, column) => row[column] ?? ''));
        }
        return head.length > 1 && rows.length ? { kind: 'table', head, rows, length: rows.length + 2 } : null;
    }
    const match = /^\[(chart|flow|stat|picture)\] (.+)$/.exec(line);
    if (!match) return null;
    if (match[1] === 'picture') return { kind: 'picture', text: match[2].trim(), length: 1 };
    const [first, ...rest] = match[2].split('|').map((part) => part.trim());
    if (match[1] === 'stat') return rest[0] ? { kind: 'stat', value: first, label: rest[0], source: rest[1] ?? '', length: 1 } : null;
    if (match[1] === 'flow') return rest.length > 1 && rest.every(Boolean) ? { kind: 'flow', title: first, steps: rest, length: 1 } : null;
    const bars = rest.map((part) => {
        const at = part.lastIndexOf(':');
        const value = part.slice(at + 1).trim();
        return { label: part.slice(0, at).trim(), value, number: at > 0 ? amount(value) : null };
    });
    const top = Math.max(...bars.map((bar) => bar.number ?? 0));
    if (bars.length < 2 || top <= 0 || bars.some((bar) => bar.number === null)) return null;
    return { kind: 'chart', title: first, bars: bars.map(({ label, value, number }) => ({ label, value, share: ((number ?? 0) / top) * 100 })), length: 1 };
}

/** The words of a figure, one line per row, for places that show plain text. */
export function plainFigure(figure: RichFigure): string[] {
    if (figure.kind === 'table') return [figure.head, ...figure.rows].map((row) => row.join(' - '));
    if (figure.kind === 'chart') return [figure.title, ...figure.bars.map((bar) => `${bar.label}: ${bar.value}`)];
    if (figure.kind === 'flow') return [figure.title, ...figure.steps];
    if (figure.kind === 'stat') return [`${figure.value} ${figure.label}`];
    return [];
}

/** Starting points for the editor's Insert menu. */
export const figureTemplates: { value: string; label: string; source: string }[] = [
    { value: 'table', label: 'Table', source: '| Column 1 | Column 2 |\n| --- | --- |\n| Text | Text |\n| Text | Text |' },
    { value: 'chart', label: 'Bar chart', source: '[chart] Chart title | First: 10 h | Second: 20 h' },
    { value: 'flow', label: 'Process', source: '[flow] Process title | First stage | Second stage | Third stage' },
    { value: 'stat', label: 'Statistic', source: '[stat] 40% | What the number means | Source' },
];
