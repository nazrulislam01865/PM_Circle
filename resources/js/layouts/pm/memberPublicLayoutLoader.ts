import { lazy } from 'react';

type Layout = typeof import('./MemberDashboardLayout').MemberDashboardLayout;
let loaded: Layout | undefined;
let pending: Promise<Layout> | undefined;

export function prepareMemberPublicLayout(): Promise<Layout> {
    if (loaded) return Promise.resolve(loaded);
    if (!pending) pending = import('./MemberDashboardLayout').then(module => {
        loaded = module.MemberDashboardLayout;
        return loaded;
    }).catch(error => { pending = undefined; throw error; });
    return pending;
}

const LazyMemberDashboardLayout = lazy(() => prepareMemberPublicLayout().then(defaultLayout => ({ default: defaultLayout })));
export function memberPublicLayout() { return loaded ?? LazyMemberDashboardLayout; }

// The alternate signed-in header also imports the dashboard sidebar. Guests use HomeHeader.
type Header = typeof import('@/components/pm/SiteHeader').SiteHeader;
let loadedHeader: Header | undefined;
let pendingHeader: Promise<Header> | undefined;
export function prepareMemberSiteHeader(): Promise<Header> {
    if (loadedHeader) return Promise.resolve(loadedHeader);
    if (!pendingHeader) pendingHeader = import('@/components/pm/SiteHeader').then(module => {
        loadedHeader = module.SiteHeader;
        return loadedHeader;
    }).catch(error => { pendingHeader = undefined; throw error; });
    return pendingHeader;
}
const LazySiteHeader = lazy(() => prepareMemberSiteHeader().then(header => ({ default: header })));
export function memberSiteHeader() { return loadedHeader ?? LazySiteHeader; }
