import type communityPublic from '@/data/community-public.json';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { formatName, GrowthPost } from '@/components/community/growth/GrowthPost';
import { GrowthRelated } from '@/components/community/growth/GrowthAside';
import { Avatar } from '@/components/pm/Avatar';
import { postAuthorHref } from '@/components/community/PostAuthorLinks';
import { GrowthCommunityComment, type GrowthCommunityCommentData } from '@/components/community/GrowthCommunityComment';
import { GrowthCommentComposer, type SavedComment } from '@/components/community/GrowthCommentComposer';
import { JoinCommunityDialog, type ReactionType } from '@/components/home/HomeEngagement';
import type { GrowthPostPreview as PostPreview } from '@/components/community/growth/GrowthPost';
import { applicationUrl as url } from '@/lib/application-url';
import '../../../css/pm-growth-community.css';

type Props = {content:Pick<typeof communityPublic, 'reader' | 'guidelines' | 'related'>;post:PostPreview; comments:{data:GrowthCommunityCommentData[];next_page_url:string|null;refresh_relevant?:boolean};
    commentSort:'relevant'|'newest'|'oldest'; viewerReaction:ReactionType|null; viewerSaved:boolean; viewerLikedCommentIds:number[];
    viewerCommentReactions?:Record<number,ReactionType>; relatedPosts:{id:number;title?:string;body:string}[];
    todayScenario?:{slug:string;title:string;summary:string}|null; growthNews?:{slug:string;title:string}|null };
export default function PostShow(props:Props){return <Conversation key={props.post.id} {...props}/>;}
function Conversation({content,post,comments,commentSort='relevant',viewerReaction,viewerSaved,viewerLikedCommentIds=[],viewerCommentReactions={},relatedPosts=[],todayScenario,growthNews}:Props){
    const {auth,emailVerificationRequired,memberShell}=usePage<{memberShell?:{plan?:string;featureAccess?:{anonymous?:boolean}};auth:{user:{id:number;name:string;avatar_path?:string|null;onboarding_step:number;is_admin?:boolean;status?:string;email_verified_at?:string|null}|null};emailVerificationRequired:boolean}>().props;
    const user=auth?.user,member=Boolean(user && !user.is_admin && (!user.status || user.status==='active') && user.onboarding_step>=3 && (!emailVerificationRequired || user.email_verified_at));
    const [join,setJoin]=useState<string|null>(null),[composing,compose]=useState(false),[local,setLocal]=useState<GrowthCommunityCommentData[]>([]),[count,setCount]=useState(post.comments_count??0);
    const viewer={name:user?.name??'',avatar_path:user?.avatar_path},profile=postAuthorHref(post),back=()=>router.visit(url('/community'));
    function added(saved:SavedComment){setLocal(prev=>[{...saved,author:{id:saved.author.id,name:saved.author.name,profile_url:saved.author.profile_url??null,profile:{avatar_path:saved.author.avatar_path}},replies:[]},...prev.filter(x=>x.id!==saved.id)]);setCount(n=>saved.post_comments_count??n+1);compose(false);}
    const [closed,setClosed]=useState(Boolean(post.comments_closed));
    const anonymousAllowed=Boolean(memberShell?.featureAccess?.anonymous??['pro','premium'].includes(memberShell?.plan??''));
    useEffect(()=>{const change=(e:Event)=>{const d=(e as CustomEvent<{id:number;closed:boolean}>).detail;if(d?.id===post.id){setClosed(d.closed);if(d.closed)compose(false);}};window.addEventListener('growth-comments',change);return ()=>window.removeEventListener('growth-comments',change);},[post.id]);
    const rows=comments.data.filter(c=>!local.some(l=>l.id===c.id)),shown=commentSort==='oldest'?[...rows,...local.slice().reverse()]:[...local,...rows];
    return <GrowthLayout mainClassName="wrap section gc-detail"><Head title={post.title||content.reader.defaultTitle}/>
        <Link className="link" href={url('/community')}>{content.reader.backLabel}</Link><div className="spacer"/>
        <div className="split"><div className="stack">
            <GrowthPost post={{...post,comments_count:count,viewer_reaction:viewerReaction,viewer_saved:viewerSaved}} mode="detail" isGuest={!member} onJoin={setJoin}
              onRemoved={back} onHiddenChange={v=>{if(v)back();}} onUpdated={updated=>updated.status && updated.status!=='published'?router.visit(url('/community?tab=private')):router.reload({only:['post']})}/>
            <section className="card gc-comments" id="post-comments"><div className="between"><h2>{content.reader.discussionTitle} <small>({count})</small></h2>
              <select aria-label={content.reader.sortLabel} value={commentSort} onChange={e=>router.get(url('/posts/'+post.id),{sort:e.target.value},{preserveScroll:true})}>{([['relevant', content.reader.relevantLabel], ['newest', content.reader.newestLabel], ['oldest', content.reader.oldestLabel]]).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
              <div className="gc-comment-box">{closed?<p className="notice">{content.reader.closedNotice}</p>:composing&&member?<GrowthCommentComposer allowAnonymous={anonymousAllowed} maxLength={2000} postId={post.id} avatarName={viewer.name} avatarSrc={viewer.avatar_path} canInteract={member} onJoin={setJoin} onCreated={added}/>:member?<button className="btn outline" onClick={()=>compose(true)}>{content.reader.commentLabel}</button>:<Link className="btn outline" href={url('/login')}>{content.reader.signInLabel}</Link>}</div>
              {shown.map(c=><GrowthCommunityComment growthControls={{closed,anonymousAllowed,canHighlight:member&&Boolean(post.viewer_is_author)&&formatName(post.topic)==='Question'}} key={c.id} comment={c} postId={post.id} postAuthor={post.author.name} canInteract={member} likedIds={viewerLikedCommentIds} viewerReactions={viewerCommentReactions} demo={false} viewer={viewer} onCommentAdded={n=>setCount(p=>n??p+1)}/>)}
              {!shown.length&&<div className="empty">{content.reader.emptyText}</div>}
              {comments.refresh_relevant&&<Link className="link" href={url('/posts/'+post.id+'?sort=relevant')}>{content.reader.refreshLabel}</Link>}
              {comments.next_page_url&&<Link className="link" href={url(comments.next_page_url)}>{content.reader.moreLabel}</Link>}
            </section>
        </div><aside className="sidebar stack">{!post.is_anonymous&&<section className="card"><h3>{content.reader.authorTitle}</h3><div className="author row"><Avatar name={post.author.name} src={post.author.profile?.avatar_path} disableDemoFallback/><div><strong>{post.author.name}</strong><div className="small">{post.author.profile?.role}</div></div></div>{profile&&<Link className="link" href={url(profile)}>{content.reader.viewProfileLabel}</Link>}</section>}
          <section className="card"><h3>{content.reader.relatedTitle}</h3>{relatedPosts.length?relatedPosts.map(p=><p className="gc-related" key={p.id}><Link className="link" href={url('/posts/'+p.id)}>{p.title||p.body.slice(0,60)}</Link></p>):<p>{content.reader.relatedEmptyText}</p>}</section>
          <section className="card"><h3>{content.guidelines.title}</h3><p>{content.guidelines.description}</p><Link className="link" href={url('/help-center')}>{content.guidelines.readLabel}</Link></section>
          <GrowthRelated content={content.related} scenario={todayScenario} story={growthNews}/></aside></div>
        <JoinCommunityDialog action={join} onClose={()=>setJoin(null)} hasAccount={Boolean(user)}/>
    </GrowthLayout>;
}
