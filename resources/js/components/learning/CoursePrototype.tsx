import type { ProgressReasonData } from '@/types/learning';
import { ProgressReason } from './CourseUpdates';
import { CourseTierBadge } from '@/components/pm/PlanBadge';
import { tr } from '@/lib/i18n';
import { Link } from '@inertiajs/react';
import { BookOpen } from 'lucide-react';
import type { ReactNode } from 'react';
import { applicationUrl } from '@/lib/application-url';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { CourseCoverImage } from './CourseCoverImage';
import type { DemoCourseData } from '@/types/learning';
import '../../../css/pm-course-prototype.css';

export function CourseSurface({children, compactMemberIntro = false}: {children:ReactNode; compactMemberIntro?:boolean}) {
    return <PublicLayout siteLayout active="/learning"><div className={`pmw-prototype pm-course-reference${compactMemberIntro ? ' pm-member-learning-page' : ''}`}><div className="co wrap section">{children}</div></div></PublicLayout>;
}
export function CourseIntro({title,description}:{title:string;description:string}) {
    return <header className="intro"><h1>{title}</h1><p>{description}</p></header>;
}
export function CourseLink({to,children,kind='link',current,keepScroll}:{to:string;children:ReactNode;kind?:string;current?:boolean;keepScroll?:boolean}) {
    return <Link href={applicationUrl(to)} preserveScroll={keepScroll} className={kind} aria-current={current?'page':undefined}>{children}</Link>;
}
export function CourseNav({root,active}:{root:string;active?:'catalog'|'learning'|'notes'}) {
    return <nav className="co-nav" aria-label="Courses">{([['catalog',root,'Explore courses'],['learning',root+'/my-learning','My Learning'],['notes',root+'/my-learning?view=notes','Highlights & notes']] as const).map(([key,to,label])=><CourseLink key={key} to={to} kind={key===active?'active':''} current={key===active} keepScroll>{label}</CourseLink>)}</nav>;
}
export function LibraryTabs({root,active}:{root:string;active:'progress'|'saved'|'done'|'notes'}) {
    return <nav className="co-nav co-library-tabs" aria-label="Learning library">{([['progress',root+'/my-learning','In progress'],['saved','/saved-courses','Saved courses'],['done',root+'/my-learning?view=done','Completed'],['notes',root+'/my-learning?view=notes','Highlights & notes']] as const).map(([key,to,label])=><CourseLink key={key} to={to} kind={key===active?'active':''} current={key===active} keepScroll>{label}</CourseLink>)}</nav>;
}
export const tierLabel=(tier:string)=>tier==='free'?'Free':tier==='pro'?'Pro':tier==='plus'||tier==='paid'?'Plus':'Paid';
export function durationLabel(m:number) { return m<1?'':m<60?tr('{0} min',[m]):tr('{0} hr',[Math.floor(m/60)])+(m%60?' '+tr('{0} min',[m%60]):''); }
export function CourseArt({src,fallbackIcon,hero=false,topic,tier}:{src?:string|null;fallbackIcon?:string;hero?:boolean;topic:string;tier:DemoCourseData['accessTier']}) {
    const icon = fallbackIcon ? <img src={applicationUrl(fallbackIcon)} alt="" className="ico" style={{objectFit:'contain'}}/> : <BookOpen className="ico"/>;
    // The 16:9 space is always kept: the cover sits over the placeholder, which shows when there is none or it fails to load.
    return <div className={'co-cover '+(tier==='free'?'mint':'violet')+(hero?' is-hero':'')} aria-hidden="true">{icon}<span>{topic}</span><CourseCoverImage src={src} lazy={!hero}/></div>;
}
type TileData=Pick<DemoCourseData,'title'|'summary'|'level'|'accessTier'|'coverUrl'|'minutes'|'lessonCount'|'category'>;
/** "2 new lessons · 1 updated lesson" */
export const newsLine=(news:{newLessons:number;updatedLessons:number})=>[
    news.newLessons>0?tr(news.newLessons===1?'{0} new lesson':'{0} new lessons',[news.newLessons]):null,
    news.updatedLessons>0?tr(news.updatedLessons===1?'{0} updated lesson':'{0} updated lessons',[news.updatedLessons]):null,
].filter(Boolean).join(' · ');

export function CourseTile({course,to,action,actionTo=to,extra,progress,library=false,fallbackCover,fallbackIcon}:{course:TileData;fallbackCover?:string;fallbackIcon?:string;to:string;action:string;actionTo?:string;extra?:ReactNode;library?:boolean;progress?:{percent:number;completed:number;total:number;news?:{newLessons:number;updatedLessons:number}|null;reason?:ProgressReasonData|null}}) {
    return <article className="card co-card"><CourseArt src={course.coverUrl || fallbackCover} fallbackIcon={fallbackIcon} topic={course.category} tier={course.accessTier}/><div className="co-card-body"><div className="co-tags"><CourseTierBadge tier={course.accessTier}/>{course.level&&<span className="tag ink">{course.level}</span>}</div><h3><CourseLink to={to} kind="co-title">{course.title}</CourseLink></h3><p>{course.summary}</p>{(!library || course.lessonCount !== 0) && <p className="small">{[course.lessonCount!==undefined?course.lessonCount===1?tr('{0} lesson',[course.lessonCount]):tr('{0} lessons',[course.lessonCount]):null,durationLabel(course.minutes), library ? 'Reading and practice' : null].filter(Boolean).join(' · ')}</p>}{progress&&<><progress className="co-progress" max="100" value={progress.percent} aria-label={progress.percent+' percent completed'}/><p className="small">{progress.completed} of {progress.total} lessons completed</p><ProgressReason reason={progress.reason}/>{progress.news&&newsLine(progress.news)&&<p className="small co-card-news">{newsLine(progress.news)}</p>}</>}<div className="rb-actions"><CourseLink to={actionTo} kind="btn">{action}</CourseLink>{extra}</div></div></article>;
}
