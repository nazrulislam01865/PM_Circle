const address = /https?:\/\/[^\s<>"]+/gi;
const clean = (url: string) => url.replace(/[.,;:!?)\]}'’”]+$/u, '');

function host(url: string) {
    try {
        return new URL(url).hostname.replace(/^www\./, '');
    } catch {
        return url;
    }
}

function Anchor({ url, children }: { url: string; children: string }) {
    return (
        <a
            className="pm-reference-link"
            href={url}
            target="_blank"
            rel="noopener noreferrer nofollow"
        >
            {children}
            <span className="sr-only"> (opens in a new tab)</span>
        </a>
    );
}

/** One reference: "Title — https://…" becomes a titled link; any other address in the text is linked in place. */
function Reference({ text }: { text: string }) {
    const urls = (text.match(address) ?? []).map(clean);
    if (!urls.length) return <>{text}</>;
    if (urls.length === 1) {
        const title = text
            .replace(urls[0], '')
            .replace(/\s*[-–—|:(<[]*\s*[)>\].]*\s*$/u, '')
            .trim();
        const rest = text.slice(text.indexOf(urls[0]) + urls[0].length);
        if (!/[\p{L}\p{N}]/u.test(rest))
            return title && title !== host(urls[0]) ? (
                <>
                    <Anchor url={urls[0]}>{title}</Anchor>{' '}
                    <span className="pm-reference-host">{host(urls[0])}</span>
                </>
            ) : (
                <Anchor url={urls[0]}>{urls[0]}</Anchor>
            );
    }
    const parts: (string | { url: string })[] = [];
    let from = 0;
    for (const url of urls) {
        const at = text.indexOf(url, from);
        parts.push(text.slice(from, at), { url });
        from = at + url.length;
    }
    parts.push(text.slice(from));
    return (
        <>
            {parts.map((part, index) =>
                typeof part === 'string' ? (
                    <span key={index}>{part}</span>
                ) : (
                    <Anchor key={index} url={part.url}>
                        {part.url}
                    </Anchor>
                ),
            )}
        </>
    );
}

/** Reference lines as a readable list with real links. Text is never treated as HTML. */
export function LinkedReferences({ text }: { text: string | string[] }) {
    const lines = (Array.isArray(text) ? text : text.split(/\r?\n/))
        .map((line) => line.trim())
        .filter(Boolean);
    if (!lines.length) return null;
    return (
        <ul className="pm-reference-list">
            {lines.map((line, index) => (
                <li key={index}>
                    <Reference text={line} />
                </li>
            ))}
        </ul>
    );
}
