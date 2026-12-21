import { usePage } from '@inertiajs/react';
import defaults from '@/data/explore-menu.json';
import type { GrowthMobileIcon } from '@/components/pm/GrowthMobileIcon';

type IconName = Parameters<typeof GrowthMobileIcon>[0]['name'];
type Key = Exclude<keyof typeof defaults, 'banner'>;
type ExploreMenuContent = { banner: typeof defaults.banner } & Record<Key, {title:string;description:string;iconImage:string|null}>;
const destinations: Record<Key, {href:string; glyph:IconName; memberHref?:string}> = {
    'discover': {href:'/newsroom', glyph:'news'},
    'practice': {href:'/daily-challenge', glyph:'challenge'},
    'connect': {href:'/community', glyph:'community'},
    'courses': {href:'/learning', glyph:'book'},
    'my-learning': {href:'/dashboard/learning/my-learning', glyph:'growth'},
    'my-growth': {href:'/dashboard?growth=overview', glyph:'growth'},
    'resume': {href:'/ai-resume-assistant?view=builder', glyph:'news', memberHref:'/dashboard/resume-assistant'},
    'interview': {href:'/interview-preparation', glyph:'spark'},
    'usage': {href:'/membership?view=usage', glyph:'growth'},
    'plans': {href:'/pricing?view=membership', glyph:'grid', memberHref:'/membership'},
    'help': {href:'/contact?view=support', glyph:'comment', memberHref:'/help-center/contact'},
    'ai': {href:'/explore-ai', glyph:'spark'},
};

export function useExploreMenu(member=false) {
    const page = usePage<{exploreMenu?:ExploreMenuContent}>();
    const copy = page.props.exploreMenu ?? defaults;
    return { banner:copy.banner, entries:(Object.keys(destinations) as Key[]).map(key => {
        const {href, memberHref, glyph} = destinations[key];
        return {key, href:member && memberHref ? memberHref : href, glyph, ...copy[key]};
    })};
}
