import { EditorialIcon } from '@/components/pm/EditorialIcon';
import type editorial from '@/data/member-directory.json';
import { Head, Link } from '@inertiajs/react';
import { UserRoundX } from 'lucide-react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';

export default function Unavailable({content,ownerPreviewHref}:{content:Pick<typeof editorial, 'unavailable'>;ownerPreviewHref?:string}) {
    return <GrowthLayout mainClassName="wrap section"><Head title={content.unavailable.title}/>
        {ownerPreviewHref&&<Link className="btn outline" href={applicationUrl(ownerPreviewHref)}>{content.unavailable.ownerLinkLabel}</Link>}
        <div className="empty"><EditorialIcon src={content.unavailable.icon} size={20} className="ico"><UserRoundX className="ico" aria-hidden="true"/></EditorialIcon><p>{ownerPreviewHref?content.unavailable.ownerPreviewText:content.unavailable.guestText}</p>
        {!ownerPreviewHref&&<Link className="link" href={applicationUrl('/members')}>{content.unavailable.directoryLabel}</Link>}</div></GrowthLayout>;
}
