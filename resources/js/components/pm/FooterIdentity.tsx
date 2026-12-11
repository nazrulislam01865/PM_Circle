import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { Facebook, Github, Globe, Instagram, Link as LinkIcon, Linkedin, Mail, MessageCircle, Twitter, Youtube } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BrandArtwork, useSiteBranding } from '@/components/pm/Brand';
import type { SiteFooterContent } from '@/types/pmp-public';

export const footerSocialIcons = {
    facebook: Facebook, instagram: Instagram, youtube: Youtube, linkedin: Linkedin,
    globe: Globe, mail: Mail, link: LinkIcon, 'message-circle': MessageCircle, github: Github, twitter: Twitter,
};

// Preview values are untrusted until saved. Never render an unsafe href.
export function safeFooterHref(value: string | null): boolean {
    if (!value || /[\s\\\u0000-\u001f\u007f]/.test(value)) return false;
    if (value.startsWith('/')) return !value.startsWith('//');
    try {
        const url = new URL(value);
        return value.startsWith('https://') && url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
    } catch { return false; }
}

export function FooterAnchor({ href, children, className, label }: { href: string; children: ReactNode; className?: string; label?: string }) {
    const Link = usePrimaryNavigationLink();
    const { available } = usePageVisibility();
    if (!available(href)) return className?.includes('pm-brand') ? <span className={className}>{children}</span> : null;
    if (!safeFooterHref(href)) return <span className={className}>{children}</span>;
    if (href.startsWith('https://')) return <a href={applicationUrl(href)} className={className} aria-label={label} target="_blank" rel="noopener noreferrer">{children}</a>;
    if (href.includes('#')) return <a href={applicationUrl(href)} className={className} aria-label={label}>{children}</a>;
    return <Link href={applicationUrl(href)} className={className} aria-label={label}>{children}</Link>;
}

export function FooterBrand({ content, compact = false }: { content: SiteFooterContent; compact?: boolean }) {
    const branding = useSiteBranding();
    const footerLogo = branding.footer_logo_url;
    const [failedLogo, setFailedLogo] = useState<string | null>(null);
    const imageRef = useRef<HTMLImageElement>(null);
    // Recover a failed SSR image even if its error event preceded hydration.
    useEffect(() => {
        const image = imageRef.current;
        if (footerLogo && image?.complete && image.naturalWidth === 0) setFailedLogo(footerLogo);
    }, [footerLogo]);
    return <FooterAnchor href={content.brand_href} className="pm-brand pm-unified-footer-brand" label="PMwaypoint">
        {footerLogo && failedLogo !== footerLogo
            ? <img ref={imageRef} src={applicationUrl(footerLogo)} alt={branding.name} className={`pm-brand-image pm-brand-wordmark${compact ? ' pm-brand-wordmark-small' : ''}`} onError={() => setFailedLogo(footerLogo)}/>
            : <BrandArtwork small={compact} tagline={content.brand_tagline}/>}
    </FooterAnchor>;
}

export function FooterSocial({ content, compact = false }: { content: SiteFooterContent; compact?: boolean }) {
    const active = content.socials.filter(item => item.href?.startsWith('https://') && safeFooterHref(item.href));
    if (!active.length) return null;
    return <nav className="pm-unified-footer-social" aria-label="Social media">
        {active.map((item, index) => {
            const Icon = footerSocialIcons[item.icon as keyof typeof footerSocialIcons] ?? Globe;
            return <a key={index} href={applicationUrl(item.href ?? undefined)} target="_blank" rel="noopener noreferrer" aria-label={item.label} title={item.label}>
                {item.image ? <img src={applicationUrl(item.image)} width={22} height={22} alt=""/> : <Icon size={compact ? 21 : 22} aria-hidden="true"/>}
            </a>;
        })}
    </nav>;
}
