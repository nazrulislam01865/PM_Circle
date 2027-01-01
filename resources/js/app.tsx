import { canonicalPath } from '@/lib/application-url';
import { createInertiaApp, router } from '@inertiajs/react';
import { ShareHost } from '@/components/pm/SocialShareDialog';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';
import AuthLayout from '@/layouts/auth-layout';
import { NavigationSkeleton } from '@/components/loading/NavigationSkeleton';
import { ActivityLoader } from '@/components/loading/ActivityLoader';
import { watchActivity } from '@/lib/activity';
import { ensureFullPageStyles } from '@/lib/homepageStyles';
import { prepareMemberPublicLayout, prepareMemberSiteHeader } from '@/layouts/pm/memberPublicLayoutLoader';
import { revealActiveTabSoon } from '@/lib/reveal-active-tab';
import type { ComponentType, ReactNode } from 'react';

const appName = 'PMwaypoint';
// Loaded with the first admin page, so visitors never download it.
let adminShell: ComponentType<{ children?: ReactNode }> | null = null;
const pages = import.meta.glob<{ default: ComponentType }>('./pages/**/*.tsx');

// Apply the saved appearance before any page mounts.
initializeTheme();
// Every upload and save on every page shows a loader.
watchActivity();

// Inertia retains <html> across visits, including browser back/forward.
// Sync only on navigation, not prefetch, to keep the admin boundary intact.
if (typeof document !== 'undefined') {
    router.on('navigate', ({ detail: { page } }) => {
        // The dictionary is chosen when the page loads. A changed choice, or the English admin area, needs a new load.
        if (page.props.language && page.component !== 'auth/admin-login' && page.props.language !== document.documentElement.lang) {
            window.location.reload();
            return;
        }
        const path = new URL(page.url, window.location.origin).pathname;
        const frontend = !page.component.startsWith('admin/') && !page.component.startsWith('errors/')
            && page.component !== 'auth/admin-login' && !/^\/admin(?:\/|$)/.test(canonicalPath(path));
        if (frontend) document.documentElement.dataset.pmBrand = 'growth';
        else delete document.documentElement.dataset.pmBrand;
        if (frontend) revealActiveTabSoon();
    });
}

void createInertiaApp({
    async resolve(name, page) {
        if (name === 'errors/Status') return (await pages['./pages/errors/Status.tsx']()).default;
        const auth = page?.props.auth as { user?: { is_admin?: boolean; onboarding_step?: number } | null } | undefined;
        const guestHome = name === 'public/Home' && !!page && !auth?.user;
        const memberShell = !page || (auth?.user && !auth.user.is_admin && (auth.user.onboarding_step ?? 0) >= 3 && page.props.memberShell);
        const load = pages[`./pages/${name}.tsx`];
        if (!load) throw new Error(`Unknown Inertia page: ${name}`);
        const [module] = await Promise.all([
            load(),
            guestHome ? Promise.resolve() : ensureFullPageStyles(),
            name.startsWith('admin/') ? import('@/layouts/admin/AdminLayout').then(layout => { adminShell = layout.AdminShell; }) : Promise.resolve(),
            memberShell ? prepareMemberPublicLayout() : Promise.resolve(),
            !page || (auth?.user && !auth.user.is_admin) ? prepareMemberSiteHeader() : Promise.resolve(),
        ]);
        return module.default;
    },
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            case name.startsWith('admin/'):
                return adminShell;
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
                <ActivityLoader />
                <Toaster />
                <ShareHost />
            </TooltipProvider>
        );
    },
    progress: {
        color: 'var(--pm-tone-0966e8)',
    },
});

