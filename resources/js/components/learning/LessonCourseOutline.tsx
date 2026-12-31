import { applicationUrl } from '@/lib/application-url';
import { plainFormattedText } from '@/components/learning/readingFormattingRanges';
import { Link } from '@inertiajs/react';
import { BookOpen, Check, ChevronDown, ChevronRight, FileText } from 'lucide-react';
import { useState } from 'react';
import { courseLessonHref, type CourseLessonSummary } from '@/types/learning';

import { UpdateBadge } from './CourseUpdates';
import { groupLessonModules, defaultLessonModule } from './lessonModuleOutline';

/** Completion is derived from persisted lesson progress, never from visiting a reading anchor. */
export function LessonCourseOutline({ lessons, current, next, root, slug, onJump }: {lessons:CourseLessonSummary[];current:number;next:number;root:string;slug:string;onJump:(id:string)=>void}) {
    const modules = groupLessonModules(lessons);
    const currentModule = modules.find(module=>module.lessons.some(item=>item.position===current));
    const activeModule = defaultLessonModule(modules,current,next);
    const [selection,setSelection] = useState<{context:string;module:string|null;lesson:number|null}|null>(null);
    // Reset the default expansion when the current module completes, but allow revisiting any module.
    const context = `${current}:${activeModule?.key ?? ''}:${lessons.find(item=>item.position===current)?.completed ?? false}`;
    const openModule = selection?.context===context ? selection.module : activeModule?.key ?? null;
    const openLesson = selection?.context===context ? selection.lesson : activeModule===currentModule ? current : next;
    const select = (module:string|null,lesson:number|null)=>setSelection({context,module,lesson});
    return <div className="pm-lesson-module-outline">{modules.map((module,index)=>{
        const done = module.lessons.every(item=>item.completed);
        const count = module.lessons.filter(item=>item.completed).length;
        const expanded = openModule===module.key;
        const containsCurrent = module===activeModule;
        return <section key={module.key} className={`pm-lesson-module${done?' is-completed':''}${containsCurrent&&!done?' is-current':''}`}>
            <button type="button" className="pm-lesson-module-toggle" aria-expanded={expanded} onClick={()=>select(expanded?null:module.key,expanded?null:module.lessons.some(item=>item.position===current)?current:module.lessons.find(item=>!item.completed)?.position??module.lessons[0].position)}>
                {expanded?<ChevronDown aria-hidden="true"/>:<ChevronRight aria-hidden="true"/>}<span><strong>Module {index+1} · {module.title}</strong><small>{done?'Completed':`${count} of ${module.lessons.length} lessons complete`}</small></span>{done&&<Check aria-label="Completed"/>}
            </button>
            {expanded&&<ol className="pm-lesson-module-list">{module.lessons.map(item=>{
                const isCurrent=item.position===current;
                const href=courseLessonHref(root,slug,item.position);
                const readings=item.readingHeadings?.length ? item.readingHeadings : [item.readingTitle || item.title];
                const lessonOpen=openLesson===item.position;
                return <li key={item.position} className={`pm-lesson-module-lesson${item.completed?' is-completed':''}${isCurrent?' is-current':''}`}>
                    <div className="pm-lesson-module-lesson-row"><button type="button" className="pm-lesson-module-expand" aria-label={`${lessonOpen?'Collapse':'Expand'} ${item.title}`} aria-expanded={lessonOpen} onClick={()=>select(module.key,lessonOpen?null:item.position)}>{lessonOpen?<ChevronDown/>:<ChevronRight/>}</button><Link href={applicationUrl(href)} aria-current={isCurrent?'step':undefined} onClick={event=>{if(isCurrent){event.preventDefault();onJump('lesson-reading');}}}><span>{item.title}</span>{!isCurrent&&<UpdateBadge kind={item.badge}/>}<small>{item.completed?'Completed':`Lesson ${item.position} · ${item.hasVideo?'Video & reading':'Reading'}`}</small></Link>{item.completed&&<Check aria-label="Completed"/>}</div>
                    {lessonOpen&&<ol className="pm-lesson-module-readings">{readings.map((heading,i)=>{const id=item.readingHeadings?.length?`lesson-reading-section-${i+1}`:'lesson-reading';return <li key={i}>{isCurrent?<button type="button" onClick={()=>onJump(id)}><FileText aria-hidden="true"/><span>{plainFormattedText(heading)}</span></button>:<Link href={applicationUrl(`${href}#${id}`)}><BookOpen aria-hidden="true"/><span>{plainFormattedText(heading)}</span></Link>}</li>;})}</ol>}
                </li>;
            })}</ol>}
        </section>;
    })}</div>;
}
