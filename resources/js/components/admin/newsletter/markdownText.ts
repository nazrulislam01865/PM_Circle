/**
 * The writing parts of an article are Markdown. The rich text editor shows them formatted and saves Markdown
 * again. Only the marks below are understood; `editableMarkdown` says whether a text can be shown without loss.
 */
const escapeHtml = (text: string) =>
    text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

const inlineToken =
    /\\([\\`*_[\]#>+\-.!~|])|\*\*(?=\S)([\s\S]*?\S)\*\*|~~(?=\S)([\s\S]*?\S)~~|\*(?=[^\s*])([\s\S]*?[^\s*])\*|(?<![\w])_(?=[^\s_])([\s\S]*?[^\s_])_(?![\w])|`([^`\n]+)`|\[((?:\\.|[^\]\\])+)\]\((https?:\/\/[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)/g;

export function inlineHtml(text: string): string {
    let out = '';
    let last = 0;
    for (const found of text.matchAll(inlineToken)) {
        const [all, escaped, bold, strike, star, underscore, code, label, url] = found;
        out += escapeHtml(text.slice(last, found.index));
        last = found.index + all.length;
        if (escaped !== undefined) out += escapeHtml(escaped);
        else if (bold !== undefined) out += `<strong>${inlineHtml(bold)}</strong>`;
        else if (strike !== undefined) out += `<s>${inlineHtml(strike)}</s>`;
        else if (code !== undefined) out += `<code>${escapeHtml(code)}</code>`;
        else if (label !== undefined) out += `<a href="${escapeHtml(url)}">${inlineHtml(label)}</a>`;
        else out += `<em>${inlineHtml(star ?? underscore)}</em>`;
    }
    return out + escapeHtml(text.slice(last));
}

const heading = /^(#{1,6}) +(.*)$/;
const bullet = /^[-*+] +(.*)$/;
const numbered = /^\d{1,9}[.)] +(.*)$/;
const quote = /^> ?(.*)$/;

/** Markdown to the editor's HTML. Every text character is escaped. */
export function markdownHtml(markdown: string): string {
    const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
    let html = '';
    for (let at = 0; at < lines.length; ) {
        const line = lines[at];
        if (!line.trim()) {
            at++;
            continue;
        }
        const title = line.match(heading);
        if (title) {
            const level = Math.max(2, title[1].length);
            html += `<h${level}>${inlineHtml(title[2])}</h${level}>`;
            at++;
            continue;
        }
        const list = [bullet, numbered].find((kind) => kind.test(line));
        if (list) {
            const tag = list === bullet ? 'ul' : 'ol';
            let items = '';
            while (at < lines.length && list.test(lines[at])) items += `<li>${inlineHtml(lines[at++].match(list)![1])}</li>`;
            html += `<${tag}>${items}</${tag}>`;
            continue;
        }
        if (quote.test(line)) {
            const quoted: string[] = [];
            while (at < lines.length && quote.test(lines[at])) quoted.push(lines[at++].match(quote)![1]);
            html += `<blockquote>${inlineHtml(quoted.join('\n'))}</blockquote>`;
            continue;
        }
        const text: string[] = [];
        while (at < lines.length && lines[at].trim() && ![heading, bullet, numbered, quote].some((kind) => kind.test(lines[at])))
            text.push(lines[at++]);
        html += `<p>${inlineHtml(text.join('\n'))}</p>`;
    }
    return html || '<p><br></p>';
}

/** The parts of a DOM node that saving needs, so this can be tested without a browser. */
export type EditorNode = {
    nodeType: number;
    nodeName: string;
    textContent: string | null;
    childNodes: ArrayLike<EditorNode>;
    getAttribute?: (name: string) => string | null;
    style?: { fontWeight?: string; fontStyle?: string; textDecorationLine?: string };
};

const blockNames = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'BLOCKQUOTE']);
const children = (node: EditorNode) => Array.from(node.childNodes);
const escapeText = (text: string) =>
    text.replace(/\u00a0/g, ' ').replace(/[\\`*]/g, '\\$&').replace(/~~/g, '\\~\\~').replace(/\[(?=[^\]\n]*\]\()/g, '\\[');
// A mark wraps the words, not the spaces around them.
const wrap = (text: string, mark: string) => {
    const [, before, inside, after] = text.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
    return inside ? `${before}${mark}${inside}${mark}${after}` : text;
};

function inlineMarkdown(node: EditorNode, active: Set<string>): string {
    if (node.nodeType === 3) return active.has('code') ? (node.textContent ?? '') : escapeText(node.textContent ?? '');
    if (node.nodeType !== 1) return '';
    const name = node.nodeName;
    if (name === 'BR') return '\n';
    if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'IMG', 'VIDEO', 'SVG'].includes(name)) return '';
    const marks: string[] = [];
    const add = (mark: string, on: boolean) => {
        if (on && !active.has(mark)) marks.push(mark);
    };
    // A heading is bold already, so bold inside it is not saved.
    add('**', name === 'B' || name === 'STRONG' || Number(node.style?.fontWeight) >= 600 || node.style?.fontWeight === 'bold');
    add('*', name === 'I' || name === 'EM' || node.style?.fontStyle === 'italic');
    add('~~', ['S', 'STRIKE', 'DEL'].includes(name) || !!node.style?.textDecorationLine?.includes('line-through'));
    add('code', name === 'CODE');
    const inside = new Set([...active, ...marks]);
    let text = children(node).map((child) => inlineMarkdown(child, inside)).join('');
    for (const mark of marks.reverse()) text = wrap(text, mark === 'code' ? '`' : mark);
    const url = name === 'A' ? (node.getAttribute?.('href') ?? '') : '';
    return /^https?:\/\/\S+$/.test(url) && text ? `[${text}](${url})` : text;
}

// A paragraph that happens to start like a heading, list or quote stays a paragraph.
const plainStart = (line: string) => line.replace(/^(#{1,6} |[-+] |> ?)/, '\\$1').replace(/^(\d{1,9})([.)] )/, '$1\\$2');
const paragraph = (text: string) => text.replace(/^\n+|\n+$/g, '').split('\n').map(plainStart).join('\n');

/** The editor's content as Markdown. */
export function editorMarkdown(root: EditorNode): string {
    const blocks: string[] = [];
    let loose = '';
    const flush = () => {
        const text = paragraph(loose);
        if (text.trim()) blocks.push(text);
        loose = '';
    };
    const visit = (node: EditorNode) => {
        const name = node.nodeName;
        if (node.nodeType !== 1 || !blockNames.has(name)) {
            loose += inlineMarkdown(node, new Set());
            return;
        }
        flush();
        if (name === 'UL' || name === 'OL') {
            const items = children(node)
                .map((item) => inlineMarkdown(item, new Set()).replace(/\n+/g, ' ').trim())
                .filter(Boolean)
                .map((item, at) => `${name === 'OL' ? `${at + 1}.` : '-'} ${item}`);
            if (items.length) blocks.push(items.join('\n'));
        } else if (/^H[1-6]$/.test(name)) {
            const text = children(node).map((child) => inlineMarkdown(child, new Set(['**']))).join('').replace(/\n+/g, ' ').trim();
            if (text) blocks.push(`${'#'.repeat(Math.max(2, Number(name[1])))} ${text}`);
        } else if (children(node).some((child) => blockNames.has(child.nodeName))) {
            // Browsers sometimes put a list or a paragraph inside another block.
            children(node).forEach(visit);
            flush();
        } else {
            const text = children(node).map((child) => inlineMarkdown(child, new Set())).join('').replace(/^\n+|\n+$/g, '');
            if (!text.trim()) return;
            if (name === 'BLOCKQUOTE') blocks.push(text.split('\n').map((line) => `> ${line}`).join('\n'));
            else blocks.push(paragraph(text));
        }
    };
    children(root).forEach(visit);
    flush();
    return blocks.join('\n\n');
}
