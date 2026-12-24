import { Head, Link, router } from '@inertiajs/react';
import { AdjacentPagination } from '@/components/pm/Pagination';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { GrowthPost } from '@/components/community/growth/GrowthPost';
import type { PostPreview } from '@/components/community/PostCard';
import { applicationUrl as url } from '@/lib/application-url';
import '../../../css/pm-growth-community.css';
export default function SavedPosts({posts}:{posts:{data:PostPreview[];prev_page_url:string|null;next_page_url:string|null}}) {
    const refresh=()=>router.reload({only:['posts']});
    return <GrowthLayout mainClassName="wrap section gc-detail pm-saved-posts-route"><Head title="Saved posts"/>
       <div className="intro"><h1>Saved posts</h1><p>Discussions you saved to revisit later. Only you can see this list.</p><Link className="link pm-saved-posts-parent-link" href={url('/dashboard?growth=saved')}>My Growth / Saved</Link></div>
       <section className="stack">{posts.data.map(p=><GrowthPost key={p.id} post={{...p,viewer_saved:true}} isGuest={false} onSavedChange={value=>{if(!value)refresh();}} onRemoved={refresh} onHiddenChange={refresh} onUpdated={refresh}/>)}
       {!posts.data.length&&<div className="empty"><h3>Nothing saved yet</h3><p>Save a conversation to revisit it here.</p><Link className="link" href={url('/community')}>Explore conversations</Link></div>}</section>
       <AdjacentPagination previous={posts.prev_page_url} next={posts.next_page_url} label="Saved post pages" nextLabel="More saved posts"/></GrowthLayout>;
}
