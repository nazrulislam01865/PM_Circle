import { EditorialIcon } from '@/components/pm/EditorialIcon';
import { PublicPageCover } from '@/components/pm/PublicPageCover';
import { LaunchCard, LaunchPage, AppLink } from '@/components/billing/LaunchPanels';
import { PolicyDocumentBody } from '@/components/pm/PolicyDocumentBody';
import { PolicyNavigation, usePublishedPolicyLinks } from '@/components/pm/PolicyNavigation';

export function PolicyCentre({content}: {content: typeof import('@/data/policy-centre.json')}) {
    const items = usePublishedPolicyLinks();
    return <LaunchPage policy title={content.banner.title} subtitle={content.banner.description}>
        <PublicPageCover image={content.banner.image} alt={content.banner.imageAlt}/>
        <p className="notice pm-launch-notice">{content.banner.notice}</p>
        <PolicyNavigation current="centre" />
        <div className="pm-launch-plans">
            {items.map(item => <LaunchCard key={item.id} title={content[item.id].title}>
                <EditorialIcon src={content[item.id].iconImage} size={24}/><p>{content[item.id].description}</p>
                <div className="pm-launch-actions"><AppLink href={item.path}>{content[item.id].actionLabel}</AppLink></div>
            </LaunchCard>)}
        </div>
    </LaunchPage>;
}

export function BrowserDataHelp({content}: {content: typeof import('@/data/browser-data.json')}) {
    const items = usePublishedPolicyLinks();
    const privacy = items.find(item => item.id === 'privacy');
    const help = items.find(item => item.id === 'support');
    return <LaunchPage policy title={content.banner.title} subtitle={content.banner.description}>
        <PublicPageCover image={content.banner.image} alt={content.banner.imageAlt}/>
        <p className="notice pm-launch-notice">{content.banner.notice}</p>
        <PolicyNavigation current="browser-data" />
        <PolicyDocumentBody>
            <LaunchCard title={content.storage.title}><p>{content.storage.description}</p></LaunchCard>
            <LaunchCard title={content.clear.title}><p>{content.clear.description}</p></LaunchCard>
            <LaunchCard title={content.account.title}><p>{content.account.description}</p>
                <div className="pm-launch-actions">{privacy && <AppLink href={privacy.path}>{content.account.privacyLabel}</AppLink>}{help && <AppLink href={help.path}>{content.account.supportLabel}</AppLink>}</div>
            </LaunchCard>
        </PolicyDocumentBody>
    </LaunchPage>;
}
