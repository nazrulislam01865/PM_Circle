import { useState } from 'react';

/**
 * Radix returns focus only to its own trigger. These dialogs open from ordinary buttons, so remember
 * what had focus when the dialog appeared. Pass the result to `onCloseAutoFocus`.
 */
export function useReturnFocus() {
    const [opener] = useState(() => document.activeElement);
    return () => {
        if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
}
