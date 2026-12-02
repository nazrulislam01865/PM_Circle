import { useState } from 'react';

type ScenarioImageData = { title: string; topics: string[]; cover_image_path?: string | null };

const fallbackImage = '/images/home/explore-ai/challenge.webp';
const topicImages: Record<string, string> = {
    'hybrid delivery': 'hybrid-delivery',
    'stakeholder management': 'stakeholder-management',
    procurement: 'procurement',
    'risk and change control': 'risk-change-control',
};
// Generated editorial covers take precedence; existing scenarios retain their local fallbacks.
function scenarioImage(scenario: ScenarioImageData) {
    if (scenario.cover_image_path && /^daily-challenges\/[0-9a-f-]+\.webp$/i.test(scenario.cover_image_path)) return `/storage/${scenario.cover_image_path}`;
    if (/\brail(?:way)?\b/i.test(scenario.title)) return '/images/scenarios/rail-pilot.webp';
    for (const topic of scenario.topics ?? []) {
        const key = topic.trim().toLowerCase();
        if (Object.hasOwn(topicImages, key)) return `/images/scenarios/${topicImages[key]}.webp`;
    }
    return fallbackImage;
}

/** One image selection and fallback for the library and both detail routes. */
export function ScenarioImage({ scenario, className, loading = 'eager' }: {
    scenario: ScenarioImageData;
    className?: string;
    loading?: 'eager' | 'lazy';
}) {
    const source = scenarioImage(scenario);
    return <ScenarioImageAsset key={source} source={source} className={className} loading={loading} />;
}

function ScenarioImageAsset({ source, className, loading }: {
    source: string;
    className?: string;
    loading: 'eager' | 'lazy';
}) {
    const [src, setSrc] = useState<string | null>(source);
    if (!src) return null;

    return <img className={className} src={src} alt="" loading={loading} decoding="async"
        onError={() => setSrc(src === fallbackImage ? null : fallbackImage)} />;
}
