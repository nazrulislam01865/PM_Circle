import { BookOpen, CalendarDays, ChartNoAxesColumnIncreasing, ClipboardCheck, FileText, MessageSquare, Mic } from 'lucide-react';
import type defaults from './explore-ai.json';

export const exploreIcons = { BookOpen, CalendarDays, ChartNoAxesColumnIncreasing, ClipboardCheck, FileText, MessageSquare, Mic };
export type ExploreFeature = {
    id: string; label: string; icon: keyof typeof exploreIcons; title: string; why: string;
    sourceLabel: string | null; sourceHref: string | null; help: string[]; promptLabel: string;
    prompt: string; next: string; action: string; href: string; memberHref: string | null;
    image: string | null; initiallyOpen: 'yes' | 'no';
};
export type ExploreContent = Omit<typeof defaults, 'banner' | 'stats' | 'features'> & {
    banner: Omit<typeof defaults.banner, 'image'> & { image: string | null };
    stats: Omit<typeof defaults.stats, 'statistics'> & { statistics: { value: string; title: string; description: string; sourceLabel: string | null; sourceHref: string | null }[] };
    features: Omit<typeof defaults.features, 'featureCards'> & { featureCards: ExploreFeature[] };
};
