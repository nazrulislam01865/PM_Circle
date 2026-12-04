/** Keep Word's textual clipboard representation unless actual embedded raster images are available. */
export function courseClipboardParts(clipboard: DataTransfer, doc: Document): (string | File)[] {
    const plain = clipboard.getData('text/plain');
    const html = clipboard.getData('text/html');
    const parts: (string | File)[] = [];
    let embedded = false;
    const files = Array.from(clipboard.files).filter(file => file.type.startsWith('image/'));
    const images = files.length ? files : Array.from(clipboard.items ?? []).filter(item => item.kind === 'file' && item.type.startsWith('image/')).map(item => item.getAsFile()).filter((file): file is File => file !== null);
    if (html) {
        // An inert template is never attached to the DOM; remote URLs and active markup are not used.
        const template = doc.createElement('template');
        template.innerHTML = html;
        // Word may provide file/cid placeholders alongside actual image files. Use
        // the files only when their count matches all local placeholders exactly.
        const localImages = Array.from(template.content.querySelectorAll('img')).filter(img => /^(?:file:|cid:)/i.test(img.getAttribute('src') ?? ''));
        const localFiles = localImages.length && localImages.length === images.length ? new Map(localImages.map((img, i) => [img, images[i]])) : new Map<HTMLImageElement, File>();
        const append = (text: string) => {
            if (!text) return;
            const last = parts.at(-1);
            if (typeof last === 'string') parts[parts.length - 1] = last + text;
            else parts.push(text);
        };
        const walk = (node: Node) => {
            if (node.nodeType === 3) { append(node.textContent ?? ''); return; }
            if (node.nodeType !== 1) return;
            const element = node as HTMLElement;
            if (['SCRIPT','STYLE','TEMPLATE','NOSCRIPT','HEAD','IFRAME','OBJECT','SVG'].includes(element.tagName)) return;
            if (element.tagName === 'IMG') {
                const localFile = localFiles.get(element as HTMLImageElement);
                if (localFile) { parts.push(localFile); embedded = true; return; }
                const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(element.getAttribute('src') ?? '');
                if (!match || match[2].length > 7_100_000) return;
                try {
                    const binary = atob(match[2]);
                    if (!binary.length || binary.length > 5 * 1024 * 1024) return;
                    const type = match[1].toLowerCase();
                    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
                    parts.push(new File([bytes], `clipboard.${type.split('/')[1]}`, {type})); embedded = true;
                } catch { /* Invalid clipboard data is not inserted. */ }
                return;
            }
            if (element.tagName === 'BR') { append('\n'); return; }
            Array.from(element.childNodes).forEach(walk);
            if (['P','DIV','LI','H1','H2','H3','H4','H5','H6','TR'].includes(element.tagName)) append('\n');
        };
        Array.from(template.content.childNodes).forEach(walk);
    }
    if (embedded) return parts;
    if (plain.trim()) return [plain];
    const extracted = parts.filter((part): part is string => typeof part === 'string').join('').trimEnd();
    if (extracted.trim()) return [extracted];
    return images.length ? images : plain ? [plain] : [];
}
