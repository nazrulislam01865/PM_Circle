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
    'plans': {href:'/pricing', glyph:'grid', memberHref:'/membership'},
    'help': {href:'/help-center', glyph:'comment', memberHref:'/help-center/contact'},
    'ai': {href:'/explore-ai', glyph:'spark'},
};

/** Former sidebar pages that no header, Explore card or account link reaches; members only, after the editable cards. */
const memberOnly: {key:string; href:string; glyph:IconName; title:string; description:string}[] = [
    {key:'certificates', href:'/dashboard/learning/certificates', glyph:'book', title:'Certificates', description:'Certificates you have earned'},
    {key:'saved-courses', href:'/saved-courses', glyph:'book', title:'Saved courses', description:'Courses you saved for later'},
    {key:'milestones', href:'/dashboard?growth=milestones', glyph:'growth', title:'Milestones', description:'Goals and progress steps'},
    {key:'achievements', href:'/dashboard/features/achievements', glyph:'growth', title:'Achievements', description:'Badges and recognition'},
    {key:'members', href:'/members', glyph:'community', title:'Members', description:'Find and follow professionals'},
    {key:'saved-posts', href:'/saved-posts', glyph:'comment', title:'Saved posts', description:'Community posts you saved'},
    {key:'activity', href:'/activity-log', glyph:'grid', title:'Activity log', description:'Your recent account activity'},
];

export function useExploreMenu(member=false) {
    const page = usePage<{exploreMenu?:ExploreMenuContent}>();
    const copy = page.props.exploreMenu ?? defaults;
    return { banner:copy.banner, entries:(Object.keys(destinations) as Key[]).map(key => {
        const {href, memberHref, glyph} = destinations[key];
        return {key:key as string, href:member && memberHref ? memberHref : href, glyph, ...copy[key], ...(copy[key] ? {} : defaults[key])};
    }).concat(member ? memberOnly.map(item => ({...item, iconImage:null})) : [])};
}
