import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { usePage } from '@inertiajs/react';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { useEffect, useState } from 'react';

export type SiteBranding = {
    name: string;
    logo_url: string;
    footer_logo_url?: string;
    custom_footer_logo?: boolean;
    login_artwork_url?: string;
    signup_artwork_url?: string;
    favicon_url: string;
    apple_icon_url: string;
    logo_mode: 'symbol' | 'wordmark';
    custom_logo: boolean;
    custom_favicon: boolean;
    revision: number;
};

export const defaultBranding: SiteBranding = {
    name: 'PMwaypoint', logo_url: '/images/branding/pmwaypoint.png',
    footer_logo_url: '', custom_footer_logo: false, login_artwork_url: '', signup_artwork_url: '',
    favicon_url: '/favicon.svg?v=pmwaypoint-1', apple_icon_url: '/apple-touch-icon.png?v=pmwaypoint-1',
    logo_mode: 'symbol', custom_logo: false, custom_favicon: false, revision: 0,
};

export function useSiteBranding(): SiteBranding {
    return usePage<{ branding?: SiteBranding }>().props.branding ?? defaultBranding;
}

/** Update browser icons after an Inertia navigation, without a separate request. */
export function useBrandingIcons(branding: SiteBranding) {
    useEffect(() => {
        document.getElementById('site-favicon')?.setAttribute('href', branding.favicon_url);
        document.getElementById('site-apple-icon')?.setAttribute('href', branding.apple_icon_url);
    }, [branding.favicon_url, branding.apple_icon_url]);
}

/** A custom logo is the complete identity. Only the bundled symbol gets generated text. */
export function BrandPresentation({ branding, small = false, iconOnly = false, tagline = 'by ITQAN' }: { branding: SiteBranding; small?: boolean; iconOnly?: boolean; tagline?: string | null }) {
    const [failedLogo, setFailedLogo] = useState<string | null>(null);
    const source = iconOnly && branding.custom_favicon ? branding.favicon_url : branding.logo_url;
    const usingFallback = failedLogo === source;
    const custom = branding.custom_logo && !usingFallback;
    const artwork = usingFallback ? defaultBranding.logo_url : source;
    const imageClass = custom && !(iconOnly && branding.custom_favicon)
        ? `pm-brand-image pm-brand-wordmark${small ? ' pm-brand-wordmark-small' : ''}`
        : `pm-brand-image pm-brand-icon${small ? ' pm-brand-icon-small' : ''}`;

    return <>
        <img src={applicationUrl(artwork)} alt={custom || iconOnly ? branding.name : ''} className={imageClass}
            onError={() => setFailedLogo(source)}/>
        {!custom && !iconOnly && <span className="pm-brand-copy"><strong>{branding.name}</strong>{!small && tagline && <small translate="no">{tagline}</small>}</span>}
    </>;
}

export function BrandArtwork({ small = false, iconOnly = false, tagline = 'by ITQAN' }: { small?: boolean; iconOnly?: boolean; tagline?: string | null }) {
    const branding = useSiteBranding();
    useBrandingIcons(branding);
    return <BrandPresentation branding={branding} small={small} iconOnly={iconOnly} tagline={tagline}/>;
}

export function Brand({ small = false, iconOnly = false, href = '/' }: { small?: boolean; iconOnly?: boolean; monogram?: boolean; href?: string }) {
    const Link = usePrimaryNavigationLink();
    const { available } = usePageVisibility();
    if (!available(href)) return <span className={`pm-brand${iconOnly ? ' pm-brand-compact' : ''}`}><BrandArtwork small={small} iconOnly={iconOnly}/></span>;
    return <Link href={applicationUrl(href)} className={`pm-brand${iconOnly ? ' pm-brand-compact' : ''}`} aria-label="PMwaypoint home"><BrandArtwork small={small} iconOnly={iconOnly}/></Link>;
}
