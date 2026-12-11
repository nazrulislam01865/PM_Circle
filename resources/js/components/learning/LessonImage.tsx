import { applicationUrl } from '@/lib/application-url';
import { useState } from 'react';

export function LessonImage({src,title}:{src?:string|null;title:string}) {
    const [failed,setFailed]=useState(false);
    if(!src || failed || !(/^https:\/\//i.test(src)||/^\/learning\/courses\/[^/]+\/lessons\/\d+\/image$/.test(src)))return null;
    return <img className="pm-lesson-image" src={applicationUrl(src)} alt={`Illustration for ${title}`} decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>;
}
