/**
 * The article body is Markdown. The editor shows it as a list of parts: text, and visuals in the places where
 * readers see them. Everything here is plain text work, so the saved format does not change.
 */
export type ChartKind = 'bar' | 'line' | 'pie';
export type ListKind = 'flow' | 'checklist' | 'keypoints' | 'outline';
export type CalloutKind = 'stat' | 'note' | 'tip' | 'caution';
export type VisualKind =
    | 'picture'
    | 'table'
    | ChartKind
    | 'map'
    | ListKind
    | CalloutKind
    | 'drawing';
export type Part = { kind: 'text' | VisualKind; text: string };

export type Visual =
    | { kind: 'picture'; id: number | null; description: string; caption: string }
    | { kind: 'table'; align: string[]; rows: string[][] }
    | { kind: ChartKind | 'map'; title: string; rows: [string, string][] }
    | { kind: ListKind; title: string; items: string[] }
    | { kind: CalloutKind; text: string }
    | { kind: 'drawing'; code: string };

export const visualNames: Record<VisualKind, string> = {
    picture: 'Picture',
    table: 'Table',
    bar: 'Bar chart',
    line: 'Line chart',
    pie: 'Pie chart',
    map: 'Relationship map',
    flow: 'Flowchart',
    checklist: 'Checklist',
    keypoints: 'Key points',
    outline: 'Article roadmap',
    stat: 'Statistic',
    note: 'Context note',
    tip: 'Practical tip',
    caution: 'Caution',
    drawing: 'Drawn chart',
};

const marker =
    /^ {0,3}>[ \t]*\[!(PICTURE|BAR|LINE|PIE|MAP|FLOW|CHECKLIST|KEYPOINTS|OUTLINE|STAT|NOTE|TIP|CAUTION)\](.*)$/;
const divider = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const fence = /^ {0,3}(`{3,}|~{3,})/;

export function splitBody(body: string): Part[] {
    const lines = body.replace(/\r\n?/g, '\n').split('\n');
    const parts: Part[] = [];
    let text: string[] = [];
    let fenced = '';
    const flush = () => {
        const value = text.join('\n').replace(/^(?:[ \t]*\n)+|\s+$/g, '');
        if (value.trim()) parts.push({ kind: 'text', text: value });
        text = [];
    };
    for (let at = 0; at < lines.length; at++) {
        const line = lines[at];
        const open = line.match(fence)?.[1];
        if (fenced || open) {
            if (!fenced && open) fenced = open;
            else if (open && open[0] === fenced[0] && open.length >= fenced.length)
                fenced = '';
            text.push(line);
            continue;
        }
        const found = line.match(marker);
        let end = at;
        let kind: VisualKind | null = null;
        if (found) {
            kind = found[1].toLowerCase() as VisualKind;
            while (/^ {0,3}>/.test(lines[end + 1] ?? '') && !marker.test(lines[end + 1]))
                end++;
        } else if (/^ {0,3}<svg\b/i.test(line)) {
            while (end < lines.length - 1 && !/<\/svg>/i.test(lines[end])) end++;
            if (/<\/svg>\s*$/i.test(lines[end])) kind = 'drawing';
        } else if (
            line.includes('|') &&
            (lines[at + 1] ?? '').includes('-') &&
            divider.test(lines[at + 1]) &&
            cells(line).length === cells(lines[at + 1]).length
        ) {
            kind = 'table';
            while ((lines[end + 1] ?? '').trim() && !marker.test(lines[end + 1])) end++;
        }
        if (!kind) {
            text.push(line);
            continue;
        }
        flush();
        parts.push({ kind, text: lines.slice(at, end + 1).join('\n').trim() });
        at = end;
    }
    flush();
    return parts;
}

export const joinBody = (parts: Part[]) =>
    parts
        .map((part) => part.text.replace(/^(?:[ \t]*\n)+|\s+$/g, ''))
        .filter(Boolean)
        .join('\n\n');

/** Paragraphs of a text part. A code fence stays in one piece. */
export function paragraphs(text: string): string[] {
    const result: string[] = [];
    let fenced = false;
    let current: string[] = [];
    for (const line of text.split('\n')) {
        if (fence.test(line)) fenced = !fenced;
        if (!line.trim() && !fenced) {
            if (current.length) result.push(current.join('\n'));
            current = [];
        } else current.push(line);
    }
    if (current.length) result.push(current.join('\n'));
    return result;
}

/** Split a text part after the paragraph that holds the cursor. */
export function splitAt(text: string, caret: number): [string, string] {
    const before = text.slice(0, caret);
    const rest = text.slice(caret);
    const end = rest.search(/\n[ \t]*\n/);
    const fences = (before + (end < 0 ? '' : rest.slice(0, end))).split('\n').filter((line) => fence.test(line));
    // Inside a code block there is no safe place, so the visual goes after the whole part.
    if (end < 0 || fences.length % 2) return [text, ''];
    return [before + rest.slice(0, end), rest.slice(end).replace(/^\s*\n/, '')];
}

/** Move a visual past one paragraph, or past the visual next to it. */
export function moveVisual<T extends Part>(
    parts: T[],
    index: number,
    step: -1 | 1,
    make: (text: string) => T,
): T[] {
    const other = parts[index + step];
    if (!other) return parts;
    const next = [...parts];
    if (other.kind !== 'text') {
        [next[index], next[index + step]] = [other, parts[index]];
        return next;
    }
    const list = paragraphs(other.text);
    const moved = step < 0 ? list.pop() : list.shift();
    const kept = list.length ? [{ ...other, text: list.join('\n\n') }] : [];
    const passed = moved ? [make(moved)] : [];
    const replaced =
        step < 0 ? [...kept, parts[index], ...passed] : [...passed, parts[index], ...kept];
    next.splice(Math.min(index, index + step), 2, ...replaced);
    // Neighbouring text becomes one field again.
    return next.reduce<T[]>((all, part) => {
        const last = all[all.length - 1];
        if (last?.kind === 'text' && part.kind === 'text')
            all[all.length - 1] = { ...last, text: `${last.text}\n\n${part.text}` };
        else all.push(part);
        return all;
    }, []);
}

const quoted = (text: string) =>
    text
        .split('\n')
        .slice(1)
        .map((line) => line.replace(/^ {0,3}>[ \t]?/, ''));

function cells(line: string): string[] {
    const inner = line.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1');
    return inner
        .split(/(?<!\\)\|/)
        .map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

export function readVisual(part: Part): Visual {
    const { kind, text } = part;
    const title = text.split('\n')[0].match(marker)?.[2].trim() ?? '';
    const lines = quoted(text)
        .map((line) => line.trim())
        .filter(Boolean);
    switch (kind) {
        case 'picture':
            return {
                kind,
                id: Number(title.match(/^\d+/)?.[0]) || null,
                description: lines[0] ?? '',
                caption: lines[1] ?? '',
            };
        case 'table': {
            const [head, rule, ...rest] = text.split('\n');
            const top = cells(head);
            return {
                kind,
                align: cells(rule),
                rows: [top, ...rest.map(cells).map((row) => top.map((_, at) => row[at] ?? ''))],
            };
        }
        case 'bar':
        case 'line':
        case 'pie':
        case 'map':
            return {
                kind,
                title,
                rows: lines.map((line) => {
                    const [label, ...value] = line.split('|');
                    return [label.trim(), value.join('|').trim()];
                }),
            };
        case 'flow':
        case 'checklist':
        case 'keypoints':
        case 'outline':
            return { kind, title, items: lines };
        case 'stat':
        case 'note':
        case 'tip':
        case 'caution':
            return {
                kind,
                text: [title, ...quoted(text)].join('\n').trim(),
            };
        default:
            return { kind: 'drawing', code: text };
    }
}

const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();

export function writeVisual(visual: Visual): string {
    const head = (title = '') => `> [!${visual.kind.toUpperCase()}]${title ? ` ${oneLine(title)}` : ''}`;
    switch (visual.kind) {
        case 'picture':
            return [
                head(visual.id ? String(visual.id) : ''),
                `> ${oneLine(visual.description)}`,
                ...(oneLine(visual.caption) ? [`> ${oneLine(visual.caption)}`] : []),
            ].join('\n');
        case 'table': {
            const row = (items: string[]) =>
                `| ${items.map((item) => oneLine(item).replace(/\|/g, '\\|')).join(' | ')} |`;
            return [
                row(visual.rows[0]),
                row(visual.rows[0].map((_, at) => visual.align[at] || '---')),
                ...visual.rows.slice(1).map(row),
            ].join('\n');
        }
        case 'bar':
        case 'line':
        case 'pie':
        case 'map':
            return [
                head(visual.title),
                ...visual.rows
                    .filter(([label, value]) => label.trim() || value.trim())
                    .map(([label, value]) => `> ${oneLine(label)} | ${oneLine(value)}`),
            ].join('\n');
        case 'flow':
        case 'checklist':
        case 'keypoints':
        case 'outline':
            return [
                head(visual.title),
                ...visual.items.filter((item) => item.trim()).map((item) => `> ${oneLine(item)}`),
            ].join('\n');
        case 'drawing':
            return visual.code.trim();
        default:
            return [
                head(),
                ...visual.text
                    .trim()
                    .split('\n')
                    .map((line) => `> ${line}`.trimEnd()),
            ].join('\n');
    }
}

/** A share needs its unit in the label; the site checks for it, so the editor adds it. */
export const withUnits = (visual: Visual): Visual =>
    visual.kind === 'pie'
        ? {
              ...visual,
              rows: visual.rows.map(([label, value]): [string, string] => [
                  label.trim() && !label.includes('%') ? `${label.trim()} (%)` : label,
                  value.replace(/\s*%$/, ''),
              ]),
          }
        : visual;

/** What an editor must fix before readers can see this visual, in the same terms the server uses. */
export function visualProblem(visual: Visual): string {
    switch (visual.kind) {
        case 'picture':
            return visual.description.trim().length < 5
                ? 'Describe what the picture shows.'
                : '';
        case 'table':
            return visual.rows[0].some((cell) => !cell.trim())
                ? 'Give every column a heading.'
                : visual.rows.slice(1).some((row) => row.some((cell) => cell.trim()))
                  ? ''
                  : 'Fill in at least one row.';
        case 'bar':
        case 'line':
        case 'pie':
        case 'map': {
            const rows = visual.rows.filter(([a, b]) => a.trim() || b.trim());
            const most = visual.kind === 'map' ? 6 : 8;
            if (rows.length < 2 || rows.length > most) return `Use 2 to ${most} rows.`;
            if (rows.some(([a, b]) => !a.trim() || !b.trim())) return 'Fill in both sides of every row.';
            if (rows.some((row) => row.some((cell) => cell.includes('|')))) return 'Remove the | sign.';
            if (rows.some(([a, b]) => a.length > 90 || b.length > 90)) return 'Keep each entry under 90 characters.';
            if (visual.kind === 'map') return '';
            const numbers = rows.map(([, value]) => value.trim().replace(visual.kind === 'pie' ? /\s*%$/ : /$^/, ''));
            if (numbers.some((value) => !/^-?\d{1,12}(\.\d{1,6})?$/.test(value)))
                return 'Write each value as a plain number, such as 42 or 3.5. Put the unit in the label.';
            if (visual.kind === 'pie') {
                const values = numbers.map(Number);
                const total = values.reduce((sum, value) => sum + value, 0);
                if (new Set(rows.map(([label]) => label.trim())).size !== rows.length) return 'Give every share its own label.';
                if (values.some((value) => value < 0) || values.filter((value) => value > 0).length < 2)
                    return 'Use at least two shares above zero.';
                if (Math.abs(total - 100) > 0.1)
                    return `The shares add up to ${Math.round(total * 100) / 100}. They must add up to 100.`;
            }
            return '';
        }
        case 'flow':
        case 'checklist':
        case 'keypoints':
        case 'outline': {
            const items = visual.items.map((item) => item.trim()).filter(Boolean);
            const limit = visual.kind === 'flow' ? 60 : 100;
            if (items.length < 2 || items.length > 6) return 'Use 2 to 6 entries.';
            if (new Set(items).size !== items.length) return 'Two entries are the same.';
            if (items.some((item) => item.includes('|'))) return 'Remove the | sign.';
            return items.some((item) => item.length > limit)
                ? `Keep each entry under ${limit} characters.`
                : '';
        }
        case 'drawing':
            return /^<svg\b[\s\S]*<\/svg>$/i.test(visual.code.trim())
                ? ''
                : 'The drawing code must start with <svg> and end with </svg>.';
        default:
            if (!visual.text.trim()) return 'Write the text.';
            return visual.kind === 'stat' && !/\d/.test(visual.text)
                ? 'A statistic needs a number.'
                : '';
    }
}

export function blankVisual(kind: VisualKind): Visual {
    switch (kind) {
        case 'picture':
            return { kind, id: null, description: '', caption: '' };
        case 'table':
            return { kind, align: ['---', '---'], rows: [['', ''], ['', ''], ['', '']] };
        case 'bar':
        case 'line':
        case 'pie':
        case 'map':
            return { kind, title: '', rows: [['', ''], ['', ''], ['', '']] };
        case 'flow':
        case 'checklist':
        case 'keypoints':
        case 'outline':
            return { kind, title: '', items: ['', '', ''] };
        case 'drawing':
            return { kind, code: '' };
        default:
            return { kind, text: '' };
    }
}
