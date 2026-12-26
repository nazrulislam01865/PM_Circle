/** Files whose fixed text is translated: every screen except administration. Paths are relative to resources/js. */
const INCLUDED = ['pages/', 'layouts/', 'components/', 'data/', 'lib/home-date.ts'];
/** The admin area stays English. The other files build résumés, calendar files, AI input or exam questions. */
const EXCLUDED = [
    'pages/admin/', 'components/admin/', 'layouts/admin/', 'pages/auth/admin-login.tsx',
    'components/profile/resumeExport.ts', 'components/profile/resumePlainText.ts', 'components/profile/resumeSuggestionContext.ts',
    'components/profile/resumeAnalysisContext.ts', 'components/profile/resumeContactValue.ts', 'components/profile/resumeTemplateSample.ts',
    'components/events/eventCalendar.ts', 'components/exam/pmpPublicSampleQuestion.ts', 'components/exam/pmpReviewContent.ts',
];

export function inScope(file) {
    const path = file.replaceAll('\\', '/').split('?')[0].split('/resources/js/')[1];
    return !!path && /\.tsx?$/.test(path) && !EXCLUDED.some((prefix) => path.startsWith(prefix)) && INCLUDED.some((prefix) => path.startsWith(prefix));
}
