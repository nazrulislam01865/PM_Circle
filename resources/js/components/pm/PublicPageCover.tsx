import { applicationUrl } from '@/lib/application-url';

/** Optional administrator-selected page illustration; never replaces an article's own cover. */
export function PublicPageCover({ image, alt }: { image?: string | null; alt?: string | null }) {
    if (!image) return null;
    return <img src={applicationUrl(image)} alt={alt ?? ''} decoding="async" style={{ display: 'block', maxWidth: '100%', height: 'auto' }} />;
}
