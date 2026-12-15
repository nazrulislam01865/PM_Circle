import { memo, useMemo } from 'react';
import { ResumeTemplateThumbnail, sampleResume } from './ResumeDraftPreview';
import { visibleResumeDocument, type ResumeBuilderTemplate } from './resumeBuilderTemplates';
import { resumeTemplateSampleDocument } from './resumeTemplateSample';

// Bounded fictional sample data only; never project or paginate a member's full
// résumé just to populate a template gallery.
export const ResumeTemplateCatalogThumbnail = memo(function ResumeTemplateCatalogThumbnail({ template }: { template: ResumeBuilderTemplate }) {
    const projected = useMemo(() => visibleResumeDocument(resumeTemplateSampleDocument, template), [template]);
    return <ResumeTemplateThumbnail data={sampleResume} document={projected} template={template}/>;
});
