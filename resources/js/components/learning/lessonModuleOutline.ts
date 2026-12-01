import type { CourseLessonSummary } from '@/types/learning';

export function groupLessonModules(lessons: CourseLessonSummary[]) {
    const modules = new Map<string, {key:string; title:string; lessons:CourseLessonSummary[]}>();
    for (const item of lessons) {
        const key = item.moduleId ? `id:${item.moduleId}` : `title:${item.moduleTitle || 'Course lessons'}`;
        if (!modules.has(key)) modules.set(key, {key, title:item.moduleTitle || 'Course lessons', lessons:[]});
        modules.get(key)!.lessons.push(item);
    }
    return [...modules.values()];
}

export function defaultLessonModule(modules: ReturnType<typeof groupLessonModules>, current: number, next: number) {
    const currentModule = modules.find(module=>module.lessons.some(item=>item.position===current));
    const nextModule = modules.find(module=>module.lessons.some(item=>item.position===next&&!item.completed));
    return currentModule?.lessons.every(item=>item.completed) ? nextModule ?? currentModule : currentModule;
}
