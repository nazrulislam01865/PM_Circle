export function courseActionError(status: number) {
    if (status === 429) return 'Too many requests. Please wait a moment before trying again.';
    if (status === 401 || status === 419) return 'Your session has expired. Refresh the page or sign in again.';
    if (status === 403) return 'This action is not available with your current access.';
    if (status === 404) return 'This course or content is no longer available.';
    return 'Unable to complete this request. Please try again.';
}
