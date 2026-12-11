import { applicationUrl } from '@/lib/application-url';
import type { ImgHTMLAttributes } from 'react';
import { defaultBranding, useBrandingIcons, useSiteBranding } from '@/components/pm/Brand';

export default function AppLogoIcon(props: ImgHTMLAttributes<HTMLImageElement>) {
    const branding = useSiteBranding();
    useBrandingIcons(branding);
    return <img {...props} src={applicationUrl(branding.custom_favicon ? branding.favicon_url : branding.logo_url)} alt="" aria-hidden="true" style={{ objectFit: 'contain', ...props.style }}
        onError={event => { if (!event.currentTarget.src.endsWith(defaultBranding.logo_url)) event.currentTarget.src = defaultBranding.logo_url; }}/>;
}
