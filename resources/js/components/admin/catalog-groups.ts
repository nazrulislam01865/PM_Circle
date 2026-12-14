/** Navigation control manages site-wide header/footer menus only. */
export const navigationGroups = [
    { key: 'header_menu', label: 'Header menu' },
] as const;

/** Master data manages non-icon selections; homepage icons are uploaded per item. */
export const dropdownGroups = [
    { key: 'admin_role', label: 'Roles' },
    { key: 'career_trend_topic', label: 'Career Trends topics' },
    { key: 'career_trend_target_level', label: 'Career Trends target levels' },
    { key: 'editorial_image_ratio', label: 'Editorial image aspect ratios' },
    { key: 'signup_role', label: 'Signup roles' },
    { key: 'signup_experience', label: 'Signup experience' },
    { key: 'signup_certification', label: 'Signup certifications' },
    { key: 'course_category', label: 'Course categories' },
    { key: 'course_level', label: 'Course levels' },
    { key: 'course_access', label: 'Course access' },
    { key: 'course_question_kind', label: 'Course question formats' },
    { key: 'question_type', label: 'Question types' },
    { key: 'pmp_exam_domain', label: 'PMP exam domains' },
    { key: 'pmp_question_difficulty', label: 'PMP question difficulty' },
    { key: 'pmp_question_approach', label: 'PMP question approaches' },
    { key: 'pmp_review_status', label: 'PMP review statuses' },
    { key: 'pmp_bank_status', label: 'PMP question visibility statuses' },
    { key: 'course_question_difficulty', label: 'Course difficulty' },
    { key: 'course_resource_kind', label: 'Course resource types' },
    { key: 'interview_industry', label: 'Interview industries' },
    { key: 'interview_role', label: 'Interview PM roles' },
    { key: 'interview_experience', label: 'Interview experience levels' },
    { key: 'interview_type', label: 'Interview question types' },
    { key: 'interview_count', label: 'Interview question counts' },
    { key: 'interview_mode', label: 'Interview answer modes' },
] as const;
