import { useEffect, useState, type ComponentProps } from 'react';
import { MessageCircle } from 'lucide-react';
import { applicationUrl as url } from '@/lib/application-url';
import { Avatar } from '@/components/pm/Avatar';
import { PostAuthorLink } from '../PostAuthorLinks';
import type { CommentThreadEntry } from '../CommentThreadEntry';
import { CommentMentionText } from '../CommentMentionText';
import { ReactionPicker, type ReactionType } from '@/components/home/HomeEngagement';
export function GrowthCommentFrame({id,authorName,authorRole,avatarSrc,authorHref,createdAt,body,mentions,nested,tombstone,menu,children,branch}:ComponentProps<typeof CommentThreadEntry>){
  return <div id={id} className={'comment'+(nested?' reply':'')}>{tombstone?<p>Comment deleted</p>:<>
    <div className="between"><div className="author row"><PostAuthorLink href={authorHref} name={authorName} avatar><Avatar src={avatarSrc} name={authorName} disableDemoFallback/></PostAuthorLink>
      <div><strong><PostAuthorLink href={authorHref} name={authorName}>{authorName}</PostAuthorLink></strong><div className="small">{authorRole && <>{authorRole} · </>}<time dateTime={createdAt}>{createdAt?new Date(createdAt).toLocaleDateString(undefined,{month:'short',day:'numeric'}):''}</time></div></div></div>{menu}</div>
    <p className="body"><CommentMentionText body={body} mentions={mentions}/></p>{children}</>}{branch}</div>;
}
/** Comments react exactly like posts: the same Like picker and Clap button. */
export function GrowthCommentActions({post,comment,initial,counts,member,reply}: {post:number;comment:number;initial?:string|null;counts?:Record<string,number>;member:boolean;reply?:()=>void}){
    const [state,setState]=useState({reaction:(initial??null) as ReactionType|null,counts:counts??{},version:null as number|null});
    useEffect(()=>{setState({reaction:(initial??null) as ReactionType|null,counts:counts??{},version:null});},[initial,counts]);
    const total=Object.values(state.counts).reduce((sum,value)=>sum+value,0);
    return <div className="pm-engagement-actions pm-post-controls gc-comment-actions">
        <ReactionPicker endpoint={'/posts/'+post+'/comments/'+comment+'/reactions'} initial={state.reaction} total={total} version={state.version} postCounts={state.counts} label="comment"
            canInteract={member} onJoin={()=>window.location.assign(url('/login'))}
            onChanged={(reaction,_count,breakdown,version)=>setState({reaction,counts:breakdown??{},version:version??null})}/>
        {reply&&<button type="button" className="pm-home-action" onClick={reply}><MessageCircle size={19} aria-hidden="true"/>Reply</button>}
    </div>;
}
