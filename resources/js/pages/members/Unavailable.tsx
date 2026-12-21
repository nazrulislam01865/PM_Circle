import { Head, Link } from '@inertiajs/react';
import { UserRoundX } from 'lucide-react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';

export default function Unavailable({ownerPreviewHref}:{ownerPreviewHref?:string}) {
    return <GrowthLayout mainClassName="wrap section"><Head title="Profile unavailable"/>
        {ownerPreviewHref&&<Link className="btn outline" href={applicationUrl(ownerPreviewHref)}>Back to owner view</Link>}
        <div className="empty"><UserRoundX className="ico" aria-hidden="true"/><p>{ownerPreviewHref?'This profile is private.':'This member’s public profile is not available.'}</p>
        {!ownerPreviewHref&&<Link className="link" href={applicationUrl('/members')}>View member directory</Link>}</div></GrowthLayout>;
}
