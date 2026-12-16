import { nativeTemplateAsset } from './NativeResumePreview';
import { memo, useMemo } from 'react';
import { ResumeTemplateThumbnail, sampleResume } from './ResumeDraftPreview';
import { visibleResumeDocument, type ResumeBuilderTemplate } from './resumeBuilderTemplates';
import { resumeTemplateSampleDocument } from './resumeTemplateSample';

// Bounded fictional sample data only; never project or paginate a member's full
// résumé just to populate a template gallery.
export const ResumeTemplateCatalogThumbnail = memo(function ResumeTemplateCatalogThumbnail({ template, admin = false }: { template: ResumeBuilderTemplate; admin?: boolean }) {
    const projected = useMemo(() => visibleResumeDocument(resumeTemplateSampleDocument, template), [template]);
    if (template.style === 'native-word') return <div className="pm-resume-template-thumbnail pm-resume-native-thumbnail"><img loading="lazy" decoding="async" alt={`${template.name} template preview`} src={nativeTemplateAsset(template.id, 'thumbnail', admin)}/></div>;
    return <ResumeTemplateThumbnail data={sampleResume} document={projected} template={template}/>;
});
