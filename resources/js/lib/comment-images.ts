import { applicationUrl } from '@/lib/application-url';

/** An image inside a text comment is stored as this marker; only the random file name is in the body. */
export const COMMENT_IMAGE = /\[\[image:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:webp|gif))\]\]/g;
/** Room to keep free in a length-limited field for one image marker and its line break. */
export const COMMENT_IMAGE_LENGTH = 52;
export const COMMENT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export const commentImageUrl = (name: string) => applicationUrl(`/comment-images/${name}`);

/** Uploads the picture and returns the marker to append to the comment. */
export async function uploadCommentImage(file: File): Promise<string> {
    if (!COMMENT_IMAGE_TYPES.includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error('Choose a PNG, JPEG, WebP, or GIF image up to 5 MB.');
    const payload = new FormData();
    payload.append('image', file);
    const response = await fetch(applicationUrl('/comment-images'), {
        method: 'POST', credentials: 'same-origin', body: payload,
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' },
    });
    if (!response.ok) throw new Error(response.status === 429 ? 'Too many images. Please try again shortly.' : 'Unable to upload the image. Please try again.');
    return `[[image:${(await response.json() as { name: string }).name}]]`;
}
