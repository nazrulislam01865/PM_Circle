/** The stored outline remains compatible with the public curriculum and legacy topic links. */
export type Module = { module_id?: string; title: string; topics: string[]; summary?: string };
export type ModuleLesson = { lesson_id?: string; module_id?: string; uid?: string; title: string; section_title?: string; topic_title?: string };
export function newContentId(): string {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}
export function newLesson(module: Module) {
    return { lesson_id: newContentId(), module_id: module.module_id!, section_title: module.title, topic_title: '', title: '', body: '', lesson_type: 'reading' as const, reference_citations: [], reading_sections: [{heading:'',body:''}] };
}
export function projectModules<T extends ModuleLesson>(outline: Module[], lessons: T[]) {
    const ordered = outline.flatMap(module => lessons.filter(lesson => lesson.module_id === module.module_id).map(lesson => ({...lesson, section_title:module.title, topic_title:lesson.title})));
    return {outline: outline.map(module => ({...module, topics:ordered.filter(lesson => lesson.module_id === module.module_id).map(lesson => lesson.title)})), lessons: ordered};
}
/** Only adopt the new model for legacy courses whose topics already ARE their lessons. */
export function adoptModules<T extends ModuleLesson>(outline: Module[], lessons: T[], sourceIds?:Record<string,{lessonId:string;moduleId:string}>) {
    if (outline.every(module => !!module.module_id) && lessons.every(lesson => !!lesson.module_id && !!lesson.lesson_id)) return {outline, lessons};
    if (outline.some(module => module.module_id) || lessons.some(lesson => lesson.module_id || lesson.lesson_id)) return {outline, lessons};
    if (!outline.length || !lessons.length || outline.some(module => !module.title)) return {outline, lessons};
    const ordered = outline.flatMap(module => lessons.filter(lesson => lesson.section_title === module.title));
    if (ordered.length !== lessons.length || ordered.some((lesson, i) => lesson !== lessons[i]) || outline.some(module => {
        const children = lessons.filter(lesson => lesson.section_title === module.title);
        return children.length !== module.topics.length || children.some((lesson, i) => lesson.title !== module.topics[i] || lesson.topic_title !== lesson.title);
    })) return {outline, lessons};
    const modules = outline.map(module => {
        const first = lessons.find(lesson => lesson.section_title === module.title);
        return {...module, module_id:(first?.uid && sourceIds?.[first.uid]?.moduleId) || newContentId()};
    });
    return {outline:modules, lessons:lessons.map(lesson => ({...lesson, lesson_id:(lesson.uid && sourceIds?.[lesson.uid]?.lessonId) || lesson.uid || newContentId(), module_id:modules.find(module => module.title === lesson.section_title)!.module_id}))};
}
