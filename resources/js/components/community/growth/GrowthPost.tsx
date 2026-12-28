import { Link, usePage } from '@inertiajs/react';
import { Bookmark, MessageCircle, Share2 } from 'lucide-react';
import { useEffect, useState, type ComponentProps } from 'react';
import { applicationUrl } from '@/lib/application-url';
import { Avatar } from '@/components/pm/Avatar';
import { useGrowthPostSecondaryActions } from '../useGrowthPostSecondaryActions';
import { GrowthPostActionMenu } from '../GrowthPostActionMenu';
import { PostContent } from '../PostContent';
import { PostEngagementActions } from '../PostEngagementActions';
import { PostReactionSummary } from '../PostReactions';
import { PostPoll } from '../PostPoll';
import { PostAuthorLink, postAuthorHref, postAuthorUnavailable } from '../PostAuthorLinks';
import { type PostCard, type PostPreview } from '../PostCard';
import { ReactionPicker, type RequestToJoin } from '@/components/home/HomeEngagement';
import { communityPostByline, formatName } from '../postAppearance';
export { formatName } from '../postAppearance';

export type GrowthPostPreview = PostPreview & { comments_closed?: boolean; viewer_follows?: boolean | number };

const url = applicationUrl;
const headers = () => ({Accept: 'application/json', 'Content-Type':'application/json','X-Requested-With':'XMLHttpRequest','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? ''});
export function GrowthFollow({post, canInteract, onJoin}: {post: GrowthPostPreview; canInteract: boolean; onJoin:RequestToJoin}) {
    const [following,setFollowing]=useState(Boolean(post.viewer_follows)),[busy,setBusy]=useState(false),[error,setError]=useState('');
    useEffect(()=>{setFollowing(Boolean(post.viewer_follows));setError('')},[post.author.id,post.viewer_follows]);
    useEffect(()=>{const sync=(e:Event)=>{const result=(e as CustomEvent<{id?:number;following?:boolean}>).detail;if(result?.id===post.author.id&&typeof result.following==='boolean')setFollowing(result.following);};window.addEventListener('growth-followed',sync);return ()=>window.removeEventListener('growth-followed',sync);},[post.author.id]);
    if(post.is_anonymous || post.viewer_is_author || !postAuthorHref(post) || !post.author.id) return null;
    async function act(){if(!canInteract){onJoin('follow a member');return;} if(busy)return;setBusy(true);setError('');
        try {const r=await fetch(url('/members/'+post.author.id+'/follow'),{method:following?'DELETE':'POST',headers:headers(),credentials:'same-origin'});if(!r.ok)throw Error('This member could not be followed or unfollowed.');const j=await r.json();if(typeof j.following!=='boolean')throw Error('Follow status was not confirmed.');setFollowing(j.following);
            window.dispatchEvent(new CustomEvent('growth-followed',{detail:{id:post.author.id,following:j.following}}));
        }catch(e){setError(e instanceof Error?e.message:'Unable to update follow status.');}finally{setBusy(false);}}
    return <span><button className="link" onClick={()=>void act()} disabled={busy} aria-pressed={following}>{following?'Following':'Follow'}</button>{error&&<small role="alert">{error}</small>}</span>;
}
export function GrowthPost(props: Omit<ComponentProps<typeof PostCard>, 'post'> & { post: GrowthPostPreview }) {
    const {post,isGuest=true,onJoin=()=>{},mode='feed'}=props;
    const [state,setState]=useState({reaction:post.viewer_reaction,counts:post.reaction_breakdown??{},saved:Boolean(post.viewer_saved)});
    const [busy,setBusy]=useState(false),[error,setError]=useState('');
    useEffect(()=>{setState({reaction:post.viewer_reaction,counts:post.reaction_breakdown??{},saved:Boolean(post.viewer_saved)});},[post.id,post.viewer_reaction,post.reaction_breakdown,post.viewer_saved]);
    const secondary=useGrowthPostSecondaryActions({publicShare:post.visibility!=='members',postId:post.id,canInteract:!isGuest,onJoin,saved:state.saved,onSavedChange:v=>{setState(s=>({...s,saved:v}));props.onSavedChange?.(v);}});
    const postUrl='/posts/'+post.id, href=postAuthorHref(post), unavailable=postAuthorUnavailable(post);
    const {auth}=usePage<{auth?:{user?:{id:number}|null}}>().props;
    const [closed,setClosed]=useState(Boolean(post.comments_closed));
    useEffect(()=>setClosed(Boolean(post.comments_closed)),[post.id,post.comments_closed]);
    async function toggleComments(){if(busy)return;setBusy(true);setError('');try{const r=await fetch(url(postUrl+'/discussion-settings'),{method:'PATCH',credentials:'same-origin',headers:headers(),body:JSON.stringify({closed:!closed})});if(!r.ok)throw Error('Could not update comment settings.');const j=await r.json();setClosed(Boolean(j.closed));window.dispatchEvent(new CustomEvent('growth-comments',{detail:{id:post.id,closed:Boolean(j.closed)}}));}catch(e){setError(e instanceof Error?e.message:'Could not update comment settings.');}finally{setBusy(false);}}
    return <article className={`card post${mode==='feed'?' pm-community-feed-card':''}`}>
        <div className="between"><div className="author row"><PostAuthorLink href={href} name={post.author.name} avatar unavailable={unavailable}><Avatar src={post.author.profile?.avatar_path} name={post.author.name} disableDemoFallback/></PostAuthorLink>
        <div><strong><PostAuthorLink href={href} unavailable={unavailable} name={post.author.name}>{post.author.name}</PostAuthorLink></strong><div className="small">{communityPostByline(post)}</div></div></div>
        <div className="row"><GrowthFollow post={post} canInteract={!isGuest} onJoin={onJoin}/><GrowthPostActionMenu commentControl={{closed,busy,run:()=>void toggleComments()}} post={post} isOwner={Boolean(auth?.user && post.viewer_is_author)} authorName={post.author.name} canInteract={!isGuest} onJoin={onJoin} muted={Boolean(post.viewer_muted)} hidden={Boolean(post.viewer_hidden)} secondary={secondary} onRemoved={props.onRemoved} onUpdated={props.onUpdated} onMuteChange={props.onMuteChange} onHiddenChange={props.onHiddenChange}/></div></div>
        {!!post.tags?.length && <div className="chiprow gc-post-tags">{post.tags.map(tag=><span key={tag} className="tag ink">{tag}</span>)}</div>}
        {post.title && (mode==='detail'?<h3>{post.title}</h3>:<h3>{post.viewer_hidden?post.title:<Link href={url(postUrl)}>{post.title}</Link>}</h3>)}
        <div className="gc-body">{mode==='detail'||post.viewer_hidden?<PostContent body={post.body} image={post.image_path}/>:<Link href={url(postUrl)}><PostContent body={post.body} image={post.image_path}/></Link>}</div>
        {post.ai_generated && <p className="small">AI-generated community content</p>}
        {!post.viewer_hidden && post.topic==='Poll' && post.poll_options && <PostPoll postId={post.id} options={post.poll_options} selected={post.viewer_vote} canInteract={!isGuest} onJoin={onJoin} onVoteChanged={props.onVoteChanged}/>}
        {!post.viewer_hidden && !isGuest && mode === 'feed' && <PostEngagementActions
            postId={post.id} initial={post.viewer_reaction} total={post.reactions_count ?? post.likes_count ?? 0}
            version={post.engagement_version} breakdown={post.reaction_breakdown} comments={post.comments_count}
            canInteract onJoin={onJoin} showSave secondary={secondary} shareable={post.visibility !== 'only_me'} inlineComments={!closed}
            onReactionChange={props.onReactionChange} onCommentAdded={props.onCommentAdded}/>}
        {!post.viewer_hidden && (isGuest || mode !== 'feed') && <div className="postactions">
          <ReactionPicker key={post.id} endpoint={postUrl+'/reactions'} initial={state.reaction}
              total={post.reactions_count ?? post.likes_count} version={post.engagement_version}
              postCounts={state.counts} canInteract={!isGuest} onJoin={onJoin} showCount={false}
              afterLike={<PostReactionSummary postId={post.id} total={Object.values(state.counts).reduce<number>((sum, value) => sum + (value ?? 0), 0)} counts={state.counts}
                  onRefresh={(_total, counts) => setState(previous => ({ ...previous, counts }))}/>}
              onChanged={(reaction,count,counts,version)=>{
                  if (!counts) return;
                  setState(previous=>({...previous,reaction,counts}));
                  props.onReactionChange?.(reaction,count,counts,version);
              }}/>
          <Link href={url(postUrl+'#post-comments')} aria-label={post.comments_count+' comments'}><MessageCircle/>{post.comments_count}</Link>
          <button aria-pressed={state.saved} className={state.saved?'on':''} disabled={secondary.saveBusy} onClick={()=>void secondary.toggleSave()}><Bookmark/><span className="pm-action-label">{state.saved?'Saved':'Save'}</span></button>{post.visibility!=='only_me'&&<button onClick={()=>void secondary.share()}><Share2/><span className="pm-action-label">{secondary.copied?'Copied':'Share'}</span></button>}
        </div>}
        {(error||secondary.saveError||secondary.error)&&<p role="alert">{error||secondary.saveError||secondary.error}</p>}
    </article>;
}
