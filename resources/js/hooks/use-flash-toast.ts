import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import type { FlashToast } from '@/types/ui';

export function useFlashToast(): void {
    useEffect(() => {
        return router.on('flash', (event) => {
            const flash = (event as CustomEvent).detail?.flash;
            const data = flash?.toast as FlashToast | undefined;

            if (!data) {
                return;
            }

            toast[data.type](data.message);
        });
    }, []);

    // Without this, a click that cannot reach the server appears to do nothing.
    useEffect(() => {
        return router.on('networkError', (event) => {
            event.preventDefault();
            toast.error('We could not reach the server. Check your connection and try again.', { id: 'network-error' });
        });
    }, []);
}
