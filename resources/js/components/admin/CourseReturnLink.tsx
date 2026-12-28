import { Link, usePage } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';

const KEY = 'pm-course-return';
const COURSE = /\/learning\/ai-courses\/(create|\d+(\/\d+)?)$/;
const SETUP = /\/(master-data|ai)(\/|$)/;

/** A course author who leaves to add a category or set up AI gets one click back to the same page. */
export function CourseReturnLink() {
    const { url } = usePage();
    const [back, setBack] = useState<string | null>(null);
    useEffect(() => {
        const path = url.split(/[?#]/)[0];
        try {
            if (COURSE.test(path)) window.sessionStorage.setItem(KEY, url);
            else if (!SETUP.test(path)) window.sessionStorage.removeItem(KEY);
            setBack(SETUP.test(path) ? window.sessionStorage.getItem(KEY) : null);
        } catch {
            setBack(null);
        }
    }, [url]);
    if (!back) return null;
    return (
        <Link href={back} className="pm-admin-course-return">
            <ArrowLeft size={18} aria-hidden="true" />
            <span>Back to your course</span>
        </Link>
    );
}
