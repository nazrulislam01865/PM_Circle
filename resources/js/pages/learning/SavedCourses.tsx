import { Head } from '@inertiajs/react';
import { LearningCourseCards, LearningEmpty, MyLearningFrame, MyLearningSurface, type LibraryCourse } from '@/components/learning/MyLearningBody';
import { AdjacentPagination } from '@/components/pm/Pagination';

type SavedCoursesPage = { data: LibraryCourse[]; prev_page_url: string | null; next_page_url: string | null; current_page: number };

export default function SavedCourses({ courses }: { courses: SavedCoursesPage }) {
    const root = '/dashboard/learning';
    return <MyLearningSurface>
        <Head title="Saved courses"/>
        <MyLearningFrame root={root} view="saved">
            {courses.data.length ? <LearningCourseCards courses={courses.data} root={root}/> : <LearningEmpty root={root} view="saved" laterPage={!!courses.prev_page_url}/>}
            <AdjacentPagination previous={courses.prev_page_url} next={courses.next_page_url} label="Saved course pages" current={courses.current_page}/>
        </MyLearningFrame>
    </MyLearningSurface>;
}
