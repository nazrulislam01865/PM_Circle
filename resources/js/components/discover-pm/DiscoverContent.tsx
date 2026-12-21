import { createContext, useContext } from 'react';
import type defaults from '@/data/discover-pm-public.json';

export type DiscoverCopy = typeof defaults;
export const DiscoverCopyContext = createContext<DiscoverCopy | null>(null);

export function useDiscoverCopy(): DiscoverCopy {
    const copy = useContext(DiscoverCopyContext);
    if (!copy) throw new Error('Discover PM content was not provided.');
    return copy;
}

/** Fixed answer values and scoring keys stay stable when an editor changes display copy. */
export function discoverLabel(section:Record<string,unknown>, key:string, fallback:string):string {
    const value=section[key];
    return typeof value==='string' ? value : fallback;
}
