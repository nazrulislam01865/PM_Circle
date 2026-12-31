/** Many servers refuse request bodies over 1 MB (Nginx) or files over 2 MB (PHP), so large pictures are made smaller before upload. */
const TARGET_BYTES = 900 * 1024;

export async function shrinkImage(file: File): Promise<File> {
    if (file.size <= TARGET_BYTES || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return file;
    try {
        const bitmap = await createImageBitmap(file);
        let blob: Blob | null = null;
        // Step the longest side down until the picture is small enough.
        for (const edge of [1920, 1600, 1280, 960]) {
            const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.85));
            if (blob && blob.size <= TARGET_BYTES) break;
        }
        bitmap.close();
        if (!blob || blob.size >= file.size) return file;
        // A browser that cannot write WebP returns PNG instead, so the name follows the real type.
        const extension = blob.type === 'image/webp' ? 'webp' : 'png';

        return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.${extension}`, { type: blob.type });
    } catch {
        return file;
    }
}
