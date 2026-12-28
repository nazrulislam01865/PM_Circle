import { Head, router } from '@inertiajs/react';
import { useRef, useState, type FormEvent } from 'react';
import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { CourseIntro, CourseLink, CourseNav, CourseSurface, CourseTile, tierLabel } from './CoursePrototype';
import type { DemoCourseData } from '@/types/learning';
import type { DashboardShellData } from '@/types/dashboard';
import type { CatalogSettings } from './catalogSettings';

const ALL = '';
export function PrototypeCourseCatalog({courses,isMember,settings}:{courses:DemoCourseData[];isMember:boolean;settings:CatalogSettings|null}) {
    const root=isMember?'/dashboard/learning':'/learning';
    const page=usePage<{memberShell?:DashboardShellData|null}>();
    const memberNavigation = Boolean(isMember && page.props.memberShell);
    const search=new URLSearchParams(page.url.split('?')[1]||'');
    const blank={q:'',topic:ALL,tier:ALL,level:ALL};
    const [filters,setFilters]=useState({...blank,q:search.get('search')||'',topic:search.get('topic')||''});
    const [draft,setDraft]=useState(filters);
    const [error,setError]=useState('');const busy=useRef(false);const [saving,setSaving]=useState<string|null>(null);
    const toggle=(c:DemoCourseData)=>{if(!isMember||busy.current)return;busy.current=true;setSaving(c.slug);setError('');router.visit(applicationUrl('/learning/courses/'+encodeURIComponent(c.slug)+'/save'),{method:c.saved?'delete':'post',only:['courses'],preserveScroll:true,preserveState:true,onError:()=>setError('Your saved courses could not be updated.'),onNetworkError:()=>{setError('Connection lost. Try again.');return false;},onHttpException:()=>{setError('Your saved courses could not be updated.');return false;},onFinish:()=>{busy.current=false;setSaving(null);}})};
    const found=courses.filter(c=>(!filters.q||[c.title,c.summary,c.category,...(c.topicTags??[])].join(' ').toLowerCase().includes(filters.q.trim().toLowerCase()))&&(!filters.topic||c.category===filters.topic||c.topicTags?.includes(filters.topic))&&(!filters.tier||c.accessTier===filters.tier)&&(!filters.level||c.level===filters.level));
    const opts=(xs:string[])=>[...new Set(xs.filter(Boolean))].sort().map(x=>({value:x,label:x}));
    const withAll=(label:string,xs:{value:string;label:string}[])=>[{value:'all',label},...xs];
    const pick=(key:'topic'|'tier'|'level')=>(v:string)=>setDraft(d=>({...d,[key]:v==='all'?'':v}));
    const submit=(e:FormEvent)=>{e.preventDefault();setFilters({...draft})};
    return <CourseSurface compactMemberIntro={memberNavigation}><Head title="Courses | PMwaypoint"/><CourseIntro title={settings?.title??'Learn in small steps'} description={settings?.description??'Short, reading-first courses with practical checks you can finish at your own pace.'}/>{!memberNavigation && <CourseNav root={root} active="catalog"/>}{isMember&&courses.some(c=>c.enrolled)&&<section className="co-continue"><div><span className="tag green">{settings?.continue_eyebrow ?? 'Pick up where you left off'}</span><h2>{settings?.continue_title ?? 'My Learning'}</h2></div><CourseLink to={root+'/my-learning'} kind="btn">{settings?.continue_button ?? 'Continue learning'}</CourseLink></section>}
    <section className="co-panel card"><h2>{settings?.filter_title ?? 'Find a course'}</h2><form className="co-filters" onSubmit={submit}><label>{settings?.filter_search ?? 'Search'}<input type="search" placeholder={settings?.search_placeholder??'Stakeholders, Agile, AI…'} value={draft.q} onChange={e=>setDraft({...draft,q:e.target.value})}/></label>{settings?.topics_enabled!==false&&<label>{settings?.filter_topic ?? 'Topic'}<PMDropdown id="course-filter-topic" required value={draft.topic||'all'} placeholder={settings?.filter_all_topics ?? 'All topics'} options={withAll(settings?.filter_all_topics ?? 'All topics',opts(courses.flatMap(c=>[c.category,...(c.topicTags??[])])))} onValueChange={pick('topic')}/></label>}<label>{settings?.filter_plan ?? 'Plan'}<PMDropdown id="course-filter-plan" required value={draft.tier||'all'} placeholder={settings?.filter_any_plan ?? 'Any plan'} options={withAll(settings?.filter_any_plan ?? 'Any plan',[...new Set(courses.map(c=>c.accessTier))].map(t=>({value:t,label:tierLabel(t)})))} onValueChange={pick('tier')}/></label><label>{settings?.filter_level ?? 'Level'}<PMDropdown id="course-filter-level" required value={draft.level||'all'} placeholder={settings?.filter_all_levels ?? 'All levels'} options={withAll(settings?.filter_all_levels ?? 'All levels',opts(courses.map(c=>c.level)))} onValueChange={pick('level')}/></label><div className="rb-actions"><button className="btn">{settings?.filter_apply ?? 'Apply filters'}</button><button type="button" className="btn outline" onClick={()=>{setDraft(blank);setFilters(blank)}}>{settings?.filter_reset ?? 'Reset'}</button></div></form></section>
    <div className="co-heading"><h2>{settings?.catalogue_title ?? 'Course catalogue'}</h2><p role="status">{found.length} found</p></div>{error&&<p role="alert">{error}</p>}<div className="co-catalog">{found.map(c=><CourseTile key={c.slug} course={c} to={root+'/courses/'+encodeURIComponent(c.slug)} fallbackCover={settings?.fallback_cover} fallbackIcon={settings?.fallback_icon} action={c.enrolled?(settings?.card_continue??'Continue learning'):c.accessTier==='free'?(settings?.card_free??'Start free course'):(settings?.card_view??'View course')} extra={isMember&&page.props.memberShell?.featureAccess?.courseBrowse!==false&&<button type="button" aria-pressed={c.saved} className="btn outline" onClick={()=>toggle(c)} disabled={saving!==null}>{saving===c.slug?'Saving…':c.saved?(settings?.card_saved??'Saved ✓'):(settings?.card_save??'Save course')}</button>}/>)}</div>{!found.length&&<p className="notice">{settings?.empty_title??'No courses match those filters.'} {settings?.empty_description??'Try clearing one or two.'}</p>}
    </CourseSurface>;
}
