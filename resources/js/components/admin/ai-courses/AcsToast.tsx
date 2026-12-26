import { usePage } from '@inertiajs/react';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';

type ToastTone = 'success' | 'error' | 'warning';
type Toast = { message: string; tone: ToastTone; id: number };
type Flash = {
    status?: string | null;
    warning?: string | null;
    error?: string | null;
};

function showFlash(
    flash: Flash | null | undefined,
    show: (message: string, tone?: ToastTone) => void,
) {
    if (flash?.error) show(flash.error, 'error');
    else if (flash?.warning) show(flash.warning, 'warning');
    else if (flash?.status) show(flash.status, 'success');
}

const ToastContext = createContext<(message: string, tone?: ToastTone) => void>(
    () => undefined,
);

/** Shows a prototype toast (`#toast.toast.state-{kind}`, cleared after 2600 ms). */
export const useAcsToast = () => useContext(ToastContext);

/**
 * Renders server flash messages and validation errors as the prototype's bottom toast.
 * Reads `props.flash` (session status) and Inertia v3 page flash data.
 */
export function AcsToastProvider({ children }: { children: ReactNode }) {
    const page = usePage<{
        flash?: Flash | null;
        errors?: Record<string, string>;
    }>();
    const [toast, setToast] = useState<Toast | null>(null);
    const timer = useRef<number | undefined>(undefined);
    const show = useCallback((message: string, tone: ToastTone = 'success') => {
        window.clearTimeout(timer.current);
        setToast({ message, tone, id: Date.now() });
        timer.current = window.setTimeout(() => setToast(null), 2600);
    }, []);
    const propsFlash = page.props.flash;
    const pageFlash = (page as unknown as { flash?: Flash | null }).flash;
    const errors = page.props.errors;

    // One effect per source: a partial reload (job polling) keeps the earlier flash object,
    // so an old message is never shown twice.
    useEffect(() => {
        showFlash(pageFlash, show);
    }, [pageFlash, show]);
    useEffect(() => {
        showFlash(propsFlash, show);
    }, [propsFlash, show]);
    useEffect(() => {
        const firstError = errors
            ? Object.values(errors).find(Boolean)
            : undefined;
        if (firstError) show(String(firstError), 'error');
    }, [errors, show]);

    useEffect(() => () => window.clearTimeout(timer.current), []);

    return (
        <ToastContext.Provider value={show}>
            {children}
            <div
                className={
                    toast
                        ? `pm-acs-toast pm-acs-state--${toast.tone}`
                        : undefined
                }
                role="status"
                aria-live="polite"
            >
                {toast?.message}
            </div>
        </ToastContext.Provider>
    );
}
