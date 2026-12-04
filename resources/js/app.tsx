import { createInertiaApp } from '@inertiajs/react';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';
import AuthLayout from '@/layouts/auth-layout';
import { NavigationSkeleton } from '@/components/loading/NavigationSkeleton';

const appName = 'PMwaypoint';

// Apply the saved appearance before any page mounts.
initializeTheme();

void createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            case name === 'welcome':
            case name.startsWith('public/'):
            case name.startsWith('community/'):
            case name.startsWith('scenarios/'):
            case name.startsWith('account/'):
            case name.startsWith('learning/'):
            case name.startsWith('settings/'):
            case name === 'auth/login':
            case name === 'auth/admin-login':
            case name === 'auth/forgot-password':
            case name === 'auth/reset-password':
            case name.startsWith('auth/RegisterStep'):
                return null;
            case name.startsWith('auth/'):
                return AuthLayout;
            default:
                return null;
        }
    },
    strictMode: true,
    withApp(app) {
        return (
            <TooltipProvider delayDuration={0}>
                {app}
                <NavigationSkeleton />
                <Toaster />
            </TooltipProvider>
        );
    },
    progress: {
        color: 'var(--pm-tone-0966e8)',
    },
});

