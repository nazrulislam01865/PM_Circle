import { applicationUrl } from '@/lib/application-url';
import { useEffect, useRef, useState } from 'react';

type ScenarioImageData = {
    id: number;
    title: string;
    topics: string[];
    daily_slot?: string | null;
    cover_image_path?: string | null;
};

const fallbackImage = '/images/home/explore-ai/challenge.webp';
const topicImages: Record<string, string> = {
    'hybrid delivery': 'hybrid-delivery',
    'stakeholder management': 'stakeholder-management',
    procurement: 'procurement',
    'risk and change control': 'risk-change-control',
};

function scenarioImage(scenario: ScenarioImageData): { source: string; recovery: string | null } | null {
    const path = scenario.cover_image_path;
    if (path && /^daily-challenges\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp$/i.test(path)) {
        // Fast static delivery first; the application endpoint also works when the storage link is absent.
        return { source: `/storage/${path}`, recovery: `/scenarios/${scenario.id}/cover/${path.split('/')[1]}` };
    }
    // A daily scenario without its own cover must not show an unrelated, low-resolution image.
    if (scenario.daily_slot || path) return null;
    if (/\brail(?:way)?\b/i.test(scenario.title)) return { source: '/images/scenarios/rail-pilot.webp', recovery: fallbackImage };
    for (const topic of scenario.topics ?? []) {
        const key = topic.trim().toLowerCase();
        if (Object.hasOwn(topicImages, key)) return { source: `/images/scenarios/${topicImages[key]}.webp`, recovery: fallbackImage };
    }
    return { source: fallbackImage, recovery: null };
}

/** Shared image delivery for the library and both detail routes. Never generate on a page view. */
export function ScenarioImage({ scenario, className, loading = 'eager' }: {
    scenario: ScenarioImageData;
    className?: string;
    loading?: 'eager' | 'lazy';
}) {
    const image = scenarioImage(scenario);
    if (!image) return null;
    return <ScenarioImageAsset key={`${image.source}:${image.recovery}`} {...image} className={className} loading={loading} />;
}

function ScenarioImageAsset({ source, recovery, className, loading }: {
    source: string;
    recovery: string | null;
    className?: string;
    loading: 'eager' | 'lazy';
}) {
    const [src, setSrc] = useState<string | null>(source);
    const imageRef = useRef<HTMLImageElement>(null);

    // A server-rendered image may fail before React attaches onError. Check it after hydration too.
    useEffect(() => {
        const image = imageRef.current;
        if (src && image?.complete && image.naturalWidth === 0) {
            setSrc(current => current === src ? (src === source && recovery !== source ? recovery : null) : current);
        }
    }, [src, source, recovery]);

    if (!src) return null;
    return <img ref={imageRef} className={className} src={applicationUrl(src)} alt="" loading={loading} decoding="async"
        onError={() => setSrc(current => current === src ? (src === source && recovery !== source ? recovery : null) : current)} />;
}
