import { Bold, Heading2, Heading3, Italic, Link2, List, ListOrdered, Pilcrow, Quote, Redo2, Strikethrough, Undo2, type LucideIcon } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { editorMarkdown, markdownHtml } from './markdownText';

const tools: [string, LucideIcon, string, string?][] = [
    ['Paragraph', Pilcrow, 'formatBlock', 'p'],
    ['Heading', Heading2, 'formatBlock', 'h2'],
    ['Subheading', Heading3, 'formatBlock', 'h3'],
    ['Bold', Bold, 'bold'],
    ['Italic', Italic, 'italic'],
    ['Strike', Strikethrough, 'strikeThrough'],
    ['Bullets', List, 'insertUnorderedList'],
    ['Numbered list', ListOrdered, 'insertOrderedList'],
    ['Quote', Quote, 'formatBlock', 'blockquote'],
    ['Undo', Undo2, 'undo'],
    ['Redo', Redo2, 'redo'],
];

/** True when the editor can show this Markdown and save it back with nothing changed in meaning. */
function fits(markdown: string): boolean {
    
    const shown = (text: string) => {
        const box = document.createElement('div');
        box.innerHTML = markdownHtml(text);
        return editorMarkdown(box);
    };
    const canon = (text: string) =>
        text.replace(/\r\n?/g, '\n').replace(/^[*+] /gm, '- ').replace(/__(.+?)__/g, '**$1**').replace(/(?<!\w)_([^_\n]+)_(?!\w)/g, '*$1*')
            .replace(/\\/g, '').replace(/\s+/g, '');
    return !/ {2,}\n|<[a-z!/]|^ *\||^(```|~~~)|^ {2,}\S|!\[/m.test(markdown) && canon(shown(markdown)) === canon(markdown);
}

/** One writing part of an article, with a formatting toolbar. Saved as Markdown. */
export function MarkdownField({
    label,
    value,
    readOnly,
    onChange,
    onCaret,
}: {
    label: string;
    value: string;
    readOnly: boolean;
    onChange: (markdown: string) => void;
    /** Where the cursor is, counted in the saved text, so a new visual can go there. */
    onCaret: (at: number) => void;
}) {
    const field = useRef<HTMLDivElement>(null);
    const saved = useRef<string | null>(null);
    const range = useRef<Range | null>(null);
    const [link, setLink] = useState<string | null>(null);
    // Text the editor cannot show exactly falls back to a plain box (checked in the browser only).
    const [rich, setRich] = useState(true);

    useLayoutEffect(() => {
        const root = field.current;
        if (!root || saved.current === value) return;
        if (!fits(value)) return setRich(false);
        root.innerHTML = markdownHtml(value);
        saved.current = value;
        range.current = null;
    }, [value, rich]);

    if (!rich)
        return (
            <textarea
                className="nl-input nl-body-text"
                aria-label={label}
                rows={Math.min(18, 1 + value.split('\n').reduce((sum, line) => sum + Math.ceil((line.length + 1) / 85), 0))}
                readOnly={readOnly}
                value={value}
                onSelect={(event) => onCaret(event.currentTarget.selectionStart)}
                onChange={(event) => onChange(event.target.value)}
            />
        );

    const remember = () => {
        const root = field.current;
        const selection = window.getSelection();
        if (!root || !selection?.rangeCount || !root.contains(selection.anchorNode)) return;
        range.current = selection.getRangeAt(0).cloneRange();
        // The end of the block that holds the cursor, as a place in the saved text.
        let block: Node | null = selection.anchorNode;
        while (block && block.parentNode !== root && block !== root) block = block.parentNode;
        if (!block || block === root) return;
        const upTo = document.createElement('div');
        for (const node of Array.from(root.childNodes)) {
            upTo.append(node.cloneNode(true));
            if (node === block) break;
        }
        onCaret(editorMarkdown(upTo).length);
    };
    const sync = () => {
        const root = field.current;
        if (!root) return;
        const next = editorMarkdown(root);
        if (next === saved.current) return;
        saved.current = next;
        onChange(next);
        remember();
    };
    const run = (command: string, argument?: string) => {
        const root = field.current;
        if (!root || readOnly) return;
        root.focus({ preventScroll: true });
        const selection = window.getSelection();
        if (range.current && selection) {
            selection.removeAllRanges();
            selection.addRange(range.current);
        }
        document.execCommand('styleWithCSS', false, 'false');
        document.execCommand(command, false, argument);
        sync();
    };
    const applyLink = () => {
        const url = (link ?? '').trim();
        if (url && !/^https?:\/\/\S+$/.test(url)) return;
        run(url ? 'createLink' : 'unlink', url || undefined);
        setLink(null);
    };

    return (
        <div className="nl-rich">
            {!readOnly && (
                <div className="nl-rich-tools" role="group" aria-label="Text formatting">
                    {tools.map(([name, Icon, command, argument]) => (
                        <button key={name} type="button" className="nl-icon-button" aria-label={name} title={name}
                            onMouseDown={(event) => event.preventDefault()} onClick={() => run(command, argument)}>
                            <Icon size={16} aria-hidden="true" />
                        </button>
                    ))}
                    <button type="button" className="nl-icon-button" aria-label="Link" title="Link" aria-expanded={link !== null}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                            const at = range.current?.startContainer;
                            const element = at?.nodeType === 1 ? (at as Element) : at?.parentElement;
                            setLink(link === null ? (element?.closest('a')?.getAttribute('href') ?? 'https://') : null);
                        }}>
                        <Link2 size={16} aria-hidden="true" />
                    </button>
                </div>
            )}
            {link !== null && (
                <div className="nl-rich-link">
                    <input className="nl-input is-slim" type="url" aria-label="Web address" value={link} onChange={(event) => setLink(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key !== 'Enter') return;
                            event.preventDefault();
                            applyLink();
                        }} />
                    <button type="button" className="nl-button is-small" onClick={applyLink}>
                        {link.trim() ? 'Add link' : 'Remove link'}
                    </button>
                </div>
            )}
            <div ref={field} className="nl-rich-text" role="textbox" aria-multiline="true" aria-label={label} aria-readonly={readOnly || undefined}
                contentEditable={!readOnly} suppressContentEditableWarning spellCheck
                onInput={sync} onKeyUp={remember} onMouseUp={remember} onBlur={remember}
                onPaste={(event) => {
                    // Pasted formatting from other sites is left out; the words are kept.
                    event.preventDefault();
                    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
                }}
                onDrop={(event) => event.preventDefault()} />
        </div>
    );
}
