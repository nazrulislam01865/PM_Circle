/** Evergreen is editorial scheduling metadata, not a reader-facing category. */
export function publicEditorialLabel(value?: string | null): string | null {
    const label = value?.trim();
    return !label || label.toLowerCase() === 'evergreen' ? null : label;
}

/** Some legacy articles use editorial type as their category label. Prefer a real topic. */
export function readerTopic(category?: string | null, tags?: readonly string[]): string | null {
    return publicEditorialLabel(category) ?? (tags ?? []).map(publicEditorialLabel).find(Boolean) ?? null;
}
export function readerTag(tags: readonly string[] | undefined, category?: string | null): string | null {
    return (tags ?? []).map(publicEditorialLabel).find(tag => tag && tag.toLowerCase() !== category?.trim().toLowerCase()) ?? null;
}
