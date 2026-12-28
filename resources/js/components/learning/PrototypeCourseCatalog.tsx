import { Head, router } from '@inertiajs/react';
import { useRef, useState, type FormEvent } from 'react';
import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { CourseAiNote } from './CourseAiNote';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { StartingPoint } from './StartingPoint';
import { matchesCourseGoal, matchesCourseWeeklyHours, LEARNING_GOAL_OPTIONS, WEEKLY_HOUR_OPTIONS, type CatalogFilterSelection } from './courseCatalogSearch';
import { CourseIntro, CourseLink, CourseNav, CourseSurface, CourseTile, tierLabel } from './CoursePrototype';
import type { DemoCourseData } from '@/types/learning';
import type { DashboardShellData } from '@/types/dashboard';
import type { CatalogSettings } from './catalogSettings';

const ALL = '';
const PLANS = ['', 'free', 'plus', 'pro'];
// Courses saved as "paid" are the Plus plan's courses.
const planOf = (tier: string) => (tier === 'paid' ? 'plus' : tier);
const NO_GUIDE = { goal: 'all', weeklyHours: 'all', access: 'all' as CatalogFilterSelection['access'] };
const sortByAge = (list: DemoCourseData[], order: 'newest' | 'oldest') => {
    const way = order === 'newest' ? -1 : 1;
    return [...list].sort((a, b) => way * ((a.addedAt ?? 0) - (b.addedAt ?? 0) || (a.courseId ?? 0) - (b.courseId ?? 0)));
};
export function PrototypeCourseCatalog({courses,isMember,settings}:{courses:DemoCourseData[];isMember:boolean;settings:CatalogSettings|null}) {
    const root=isMember?'/dashboard/learning':'/learning';
    const page=usePage<{memberShell?:DashboardShellData|null}>();
    const memberNavigation = Boolean(isMember && page.props.memberShell);
    const search=new URLSearchParams(page.url.split('?')[1]||'');
    const blank={q:'',topic:ALL,tier:ALL,level:ALL};
    const [filters,setFilters]=useState({...blank,q:search.get('search')||'',topic:search.get('topic')||''});
    const [draft,setDraft]=useState(filters);
    // Order and plan act at once; the other filters wait for Apply.
    const [order,setOrder]=useState<'newest'|'oldest'>('newest');
    // Answers from the guided finder that have no filter field of their own.
    const [guide,setGuide]=useState(NO_GUIDE);
    const [error,setError]=useState('');const busy=useRef(false);const [saving,setSaving]=useState<string|null>(null);
    const toggle=(c:DemoCourseData)=>{if(!isMember||busy.current)return;busy.current=true;setSaving(c.slug);setError('');router.visit(applicationUrl('/learning/courses/'+encodeURIComponent(c.slug)+'/save'),{method:c.saved?'delete':'post',only:['courses'],preserveScroll:true,preserveState:true,onError:()=>setError('Your saved courses could not be updated.'),onNetworkError:()=>{setError('Connection lost. Try again.');return false;},onHttpException:()=>{setError('Your saved courses could not be updated.');return false;},onFinish:()=>{busy.current=false;setSaving(null);}})};
    const matching=courses.filter(c=>(!filters.q||[c.title,c.summary,c.category,...(c.topicTags??[])].join(' ').toLowerCase().includes(filters.q.trim().toLowerCase()))&&(!filters.topic||c.category===filters.topic||c.topicTags?.includes(filters.topic))&&(!filters.level||c.level===filters.level)&&matchesCourseGoal(c,guide.goal)&&matchesCourseWeeklyHours(c,guide.weeklyHours)&&(guide.access!=='paid'||c.accessTier!=='free'));
    const found=sortByAge(matching.filter(c=>!filters.tier||planOf(c.accessTier)===filters.tier),order);
    const planCount=(tier:string)=>matching.filter(c=>!tier||planOf(c.accessTier)===tier).length;
    const guided=[guide.goal!=='all'&&LEARNING_GOAL_OPTIONS.find(o=>o.value===guide.goal)?.label,guide.weeklyHours!=='all'&&'Up to '+(WEEKLY_HOUR_OPTIONS.find(o=>o.value===guide.weeklyHours)?.label??'')+' a week',guide.access==='paid'&&'Paid courses'].filter(Boolean);
    const applyGuide=(g:CatalogFilterSelection)=>{const next={q:'',topic:g.topic==='All topics'?'':g.topic,level:g.level==='all'?'':g.level,tier:g.access==='free'?'free':''};setDraft(next);setFilters(next);setGuide({goal:g.goal,weeklyHours:g.weeklyHours,access:g.access});};
    const guideChoices=(all:string,label:string,values:string[])=>[{value:all,label},...opts(values)];
    const choosePlan=(tier:string)=>{if(tier)setGuide(g=>({...g,access:'all'}));setDraft(d=>({...d,tier}));setFilters(f=>({...f,tier}));};
    const opts=(xs:string[])=>[...new Set(xs.filter(Boolean))].sort().map(x=>({value:x,label:x}));
    const withAll=(label:string,xs:{value:string;label:string}[])=>[{value:'all',label},...xs];
    const pick=(key:'topic'|'level')=>(v:string)=>setDraft(d=>({...d,[key]:v==='all'?'':v}));
    const submit=(e:FormEvent)=>{e.preventDefault();setFilters({...draft})};
    return <CourseSurface compactMemberIntro={memberNavigation}><Head title="Courses | PMwaypoint"/><CourseIntro title={settings?.title??'Learn in small steps'} description={settings?.description??'Short, reading-first courses with practical checks you can finish at your own pace.'}/>{!memberNavigation && <CourseNav root={root} active="catalog"/>}{isMember&&courses.some(c=>c.enrolled)&&<section className="co-continue"><div><span className="tag green">{settings?.continue_eyebrow ?? 'Pick up where you left off'}</span><h2>{settings?.continue_title ?? 'My Learning'}</h2></div><CourseLink to={root+'/my-learning'} kind="btn">{settings?.continue_button ?? 'Continue learning'}</CourseLink></section>}
    {settings?.starting_enabled&&<StartingPoint compact settings={settings} filters={{level:filters.level||'all',topic:filters.topic||'All topics',goal:guide.goal,weeklyHours:guide.weeklyHours,access:filters.tier==='free'?'free':guide.access}} levelOptions={guideChoices('all','All levels',courses.map(c=>c.level))} topicOptions={guideChoices('All topics','All topics',courses.map(c=>c.category))} accessOptions={[{value:'all',label:'All courses'},{value:'free',label:'Free'},{value:'paid',label:'Paid'}]} onApply={applyGuide}/>}
    <section className="co-panel card"><h2>{settings?.filter_title ?? 'Find a course'}</h2><form className="co-filters" onSubmit={submit}><label>{settings?.filter_search ?? 'Search'}<input type="search" placeholder={settings?.search_placeholder??'Stakeholders, Agile, AI…'} value={draft.q} onChange={e=>setDraft({...draft,q:e.target.value})}/></label>{settings?.topics_enabled!==false&&<label>{settings?.filter_topic ?? 'Topic'}<PMDropdown id="course-filter-topic" required value={draft.topic||'all'} placeholder={settings?.filter_all_topics ?? 'All topics'} options={withAll(settings?.filter_all_topics ?? 'All topics',opts(courses.flatMap(c=>[c.category,...(c.topicTags??[])])))} onValueChange={pick('topic')}/></label>}<label>{settings?.filter_level ?? 'Level'}<PMDropdown id="course-filter-level" required value={draft.level||'all'} placeholder={settings?.filter_all_levels ?? 'All levels'} options={withAll(settings?.filter_all_levels ?? 'All levels',opts(courses.map(c=>c.level)))} onValueChange={pick('level')}/></label><div className="rb-actions"><button className="btn">{settings?.filter_apply ?? 'Apply filters'}</button><button type="button" className="btn outline" onClick={()=>{setDraft(blank);setFilters(blank);setOrder('newest');setGuide(NO_GUIDE)}}>{settings?.filter_reset ?? 'Reset'}</button></div></form></section>
    <div className="co-heading"><h2>{settings?.catalogue_title ?? 'Course catalogue'}</h2><p role="status">{found.length} found</p></div>
    <div className="co-browse-bar"><div className="co-plans" role="group" aria-label={settings?.filter_plan ?? 'Plan'}>{PLANS.map(tier=><button type="button" key={tier||'all'} aria-pressed={filters.tier===tier} onClick={()=>choosePlan(tier)}>{tier?tierLabel(tier):(settings?.filter_any_plan ?? 'Any plan')}<small>{planCount(tier)}</small></button>)}</div><label className="co-order"><span>Sort by</span><PMDropdown id="course-order" required value={order} placeholder="Sort by" options={[{value:'newest',label:'Newest first'},{value:'oldest',label:'Oldest first'}]} onValueChange={v=>setOrder(v==='oldest'?'oldest':'newest')}/></label></div><CourseAiNote/>{guided.length>0&&<p className="co-guided" role="status"><span>Matched to you: {guided.join(' · ')}</span><button type="button" onClick={()=>setGuide(NO_GUIDE)}>Clear</button></p>}{error&&<p role="alert">{error}</p>}<div className="co-catalog">{found.map(c=><CourseTile key={c.slug} course={c} to={root+'/courses/'+encodeURIComponent(c.slug)} fallbackCover={settings?.fallback_cover} fallbackIcon={settings?.fallback_icon} action={!isMember?'Enroll now':c.enrolled?(settings?.card_continue??'Continue learning'):c.accessTier==='free'?(settings?.card_free??'Start free course'):(settings?.card_view??'View course')} extra={isMember&&page.props.memberShell?.featureAccess?.courseBrowse!==false&&<button type="button" aria-pressed={c.saved} className="btn outline" onClick={()=>toggle(c)} disabled={saving!==null}>{saving===c.slug?'Saving…':c.saved?(settings?.card_saved??'Saved ✓'):(settings?.card_save??'Save course')}</button>}/>)}</div>{!found.length&&<p className="notice">{settings?.empty_title??'No courses match those filters.'} {settings?.empty_description??'Try clearing one or two.'}</p>}
    {isMember&&<details className="co-extras"><summary>{settings?.tools_title ?? 'More learning tools'}</summary><div className="rb-actions"><CourseLink to={root+'?tab=paths'}>{settings?.tools_paths ?? 'Learning paths'}</CourseLink><CourseLink to={root+'?tab=practice'}>{settings?.tools_practice ?? 'Practice & quiz'}</CourseLink><CourseLink to={root+'?tab=exams'}>{settings?.tools_exams ?? 'Exam simulators'}</CourseLink></div></details>}</CourseSurface>;
}
