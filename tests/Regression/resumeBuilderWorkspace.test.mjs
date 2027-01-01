import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resumeBuilderGroups, resumeCompleteGroups, groupForSection } from '../../resources/js/components/profile/resumeBuilderGroups.ts';
import { visibleResumeDocument } from '../../resources/js/components/profile/resumeBuilderTemplates.ts';
import { splitEmploymentPeriod, joinEmploymentPeriod, resumeMonthValue, isCurrentResumePeriod } from '../../resources/js/components/profile/resumeEmploymentPeriod.ts';
import { resumeTemplateSampleDocument } from '../../resources/js/components/profile/resumeTemplateSample.ts';
import { privateResumeSections } from '../../resources/js/components/profile/resumeFieldSchema.ts';
const read = path=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');
test('exactly five groups contain all sixteen existing sections once and in the specified order',()=>{
    assert.deepEqual(resumeBuilderGroups.map(g=>g.label),['Personal Information','Experience & Projects','Education & Credentials','Skills & Research','Additional Information']);
    const all=resumeBuilderGroups.flatMap(g=>g.sections);
    assert.equal(all.length,16);assert.equal(new Set(all).size,16);
    assert.deepEqual([...all].sort(),['basic','summary',...privateResumeSections.map(s=>s.id)].sort());
    assert.deepEqual(resumeBuilderGroups[1].sections,['experience','projects','leadership']);
    assert.equal(groupForSection('competitions'),'skills');
});
test('template projection matches backend catalog, never changes original data, and restores hidden fields when switching back',()=>{
    const catalog=JSON.parse(execFileSync('php',['-r',`require 'app/Domain/Identity/Services/ResumeDocument.php';require 'app/Domain/Identity/Services/ResumeBuilderTemplates.php';echo json_encode(\\App\\Domain\\Identity\\Services\\ResumeBuilderTemplates::catalog());`],{encoding:'utf8'}));
    const doc={headline:'Engineer',phone:'',portfolio:'',github:'',linkedin:'',...Object.fromEntries(privateResumeSections.map(s=>[s.id,[Object.fromEntries(s.fields.map(([key])=>[key,`${s.id}-${key}`]))]]))};
    const initial=structuredClone(doc);
    assert.equal(catalog.length,6);
    for(const template of catalog){
        const view=visibleResumeDocument(doc,template);
        for(const section of privateResumeSections){
            if(!template.sections.includes(section.id))assert.deepEqual(view[section.id],[]);
            else for(const [key] of section.fields)assert.equal(view[section.id][0][key],template.hiddenFields[section.id]?.includes(key)?undefined:doc[section.id][0][key]);
        }
    }
    assert.deepEqual(doc,initial);assert.deepEqual(visibleResumeDocument(doc,catalog[0]),initial);
});
test('split dates preserve imported and edited free-text values',()=>{
    assert.deepEqual(splitEmploymentPeriod('Aug 2016 - Present'),['Aug 2016','Present']);
    assert.deepEqual(splitEmploymentPeriod(joinEmploymentPeriod('August ', 'Present ')),['August ','Present ']);
    assert.deepEqual(splitEmploymentPeriod('2024'),['2024','']);
    assert.deepEqual(splitEmploymentPeriod(joinEmploymentPeriod('','2025')),['','2025']);
});
test('native scrolling and sticky action zones, save-success completion, and shared export selection contracts',()=>{
    const page=read('resources/js/pages/account/ResumeAssistant.tsx');
    const css=read('resources/css/pm-resume-assistant.css');
    assert.match(css,/\.pm-resume-form-scroll \{ overflow:auto; min-height:0/);
    assert.match(css,/\.pm-resume-paper-viewport \{[^}]*overflow:auto/);
    assert.match(css,/grid-template-rows:auto minmax\(0,1fr\);/);
    assert.doesNotMatch(page+read('resources/js/components/profile/ResumeDraftPreview.tsx'),/onWheel|ctrlKey/);
    assert.match(page,/onSuccess:page=>\{[\s\S]*setCompleted\(nextCompleted\)[\s\S]*if\(advance&&activeIndex/);
    assert.match(page,/document:cv,version,action,[^}]*completed_groups:nextCompleted/);
    assert.match(page,/exportResumeDraft\(data,cv,format,template.id,layoutControl.value\)/);
    assert.match(page,/suggestionPreview!==null/);
});

test('builder stepper does not reuse profile import wizard classes or clip full group labels',()=>{
    const stepper=read('resources/js/components/profile/ResumeBuilderStepper.tsx');
    const css=read('resources/css/pm-resume-assistant.css');
    const importCss=read('resources/css/pm-resume-imports.css');
    assert.match(stepper,/className="pm-resume-builder-stepper"/);
    assert.doesNotMatch(stepper,/pm-resume-step(?:per)?["\s]/);
    assert.match(css,/\.pm-resume-builder-step \{[^}]*white-space:normal/);
    assert.match(css,/\.pm-resume-builder-stepper-segments \{[^}]*repeat\(5,minmax\(0,1fr\)\)/);
    assert.match(importCss,/\.pm-resume-step > span \{[^}]*width: 32px/);
});
test('live preview defaults to width fit, retains explicit full-page fit and clean Oxford header',()=>{
    const preview=read('resources/js/components/profile/ResumeDraftPreview.tsx');
    assert.match(preview,/useState<number\|'width'\|'fit'>\('width'\)/);
    assert.match(preview,/zoom==='width'\?'width':'page'/);
    assert.match(preview,/onClick=\{\(\)=>setZoom\('fit'\)\}/);
    assert.match(preview,/activeSection!=='basic'/);
    assert.match(preview,/resume-\$\{template\?\.style\?\?'classic'\}/);
    // Sections come from the template, in the member's own order.
    assert.match(preview,/arrangeResume\([^;]*template\?\.sections/);
});

test('compact icon tools retain descriptive labels, zoom actions and explicit save/AI actions',()=>{
    const button=read('resources/js/components/profile/ResumeIconButton.tsx');
    const preview=read('resources/js/components/profile/ResumeDraftPreview.tsx');
    const page=read('resources/js/pages/account/ResumeAssistant.tsx');
    const fields=read('resources/js/components/profile/ResumeDocumentFields.tsx');
    const stepper=read('resources/js/components/profile/ResumeBuilderStepper.tsx');
    assert.match(button,/aria-label=\{label\}/);
    assert.match(button,/<TooltipContent>\{label\}<\/TooltipContent>/);
    for(const label of ['Zoom out','Zoom in','Fit width','Fit to Page','Fullscreen preview','Export PDF']) assert.ok(preview.includes(`label="${label}"`));
    // One button that always offers the other view.
    assert.match(preview,/zoom==='width'\?<ResumeIconButton label="Fit to Page"/);
    assert.match(preview,/onClick=\{\(\)=>setZoom\(100\)\}/);
    assert.match(preview,/className="pm-resume-template-name"/);
    assert.match(fields,/label=\{`Remove \$\{section.title\} entry \$\{index\+1\}`\}/);
    assert.match(page,/>Save Draft<\/button>/);
    assert.doesNotMatch(page,/ResumeBuilderStepper|Save & Continue/);
    assert.match(page,/AI Score:.*Review experience with AI/);
    assert.match(stepper,/aria-current=\{active === group.id \? 'step'/);
    assert.match(stepper,/\{group.label\}/);
    assert.match(stepper,/<small>\{state\}<\/small>/);
});

test('prototype comparison expands in the form rail and preserves original wording and explicit AI consent',()=>{
    const ai=read('resources/js/components/profile/ResumeAiReview.tsx');
    const fields=read('resources/js/components/profile/ResumeDocumentFields.tsx');
    const page=read('resources/js/pages/account/ResumeAssistant.tsx');
    const css=read('resources/css/pm-resume-assistant.css');
    assert.match(ai,/<ResumeComparisonText text=\{currentDraft\?\?''\}/);
    assert.doesNotMatch(ai,/rows=\{5\} readOnly value=\{currentDraft/);
    assert.match(ai,/pm-resume-grow-text/);
    assert.match(css,/\.pm-resume-builder \.pm-resume-inline-suggestion \.pm-resume-grow-text > textarea \{[^}]*resize:none; overflow:hidden/);
    assert.match(fields,/multiline\?\(suggestion\?/);
    assert.match(page,/comparison\?<div/);
    assert.match(ai,/consent:approved,\.\.\.\(!metered\?\{accepted_max_credits:acceptedMax\}/);
    assert.doesNotMatch(ai,/per generation\./);
    assert.match(ai,/Try Another Version/);
    assert.match(ai,/Accept Changes/);
});
test('selected section indicator is rendered inside the document only and scroll follows committed pagination',()=>{
    const preview=read('resources/js/components/profile/ResumeDraftPreview.tsx');
    const css=read('resources/css/pm-resume-assistant.css');
    const page=read('resources/js/pages/account/ResumeAssistant.tsx');
    assert.match(preview,/const activePage=activeSection\?visiblePages.findIndex/);
    assert.match(preview,/\[adjustable,activeSection,activePage\]/);
    assert.match(preview,/node.scrollTo\(/);
    assert.match(preview,/pm-cv-editing-badge/);
    assert.match(preview,/Live Preview: AI Suggestions/);
    assert.doesNotMatch(preview,/className="pm-resume-preview-state"/);
    assert.match(css,/\.pm-cv-section.is-suggesting::before/);
    assert.match(preview,/adjustable&&activeSection!==undefined&&activeSection!=='basic'/);
    assert.match(page,/>Choose template<\/button>/);
    assert.match(page,/Return to my resume/);
    assert.match(page,/Try the sample/);
});

test('concise AI controls disclose credits once and draft actions sit inside the editor card',()=>{
    const page=read('resources/js/pages/account/ResumeAssistant.tsx');
    const ai=read('resources/js/components/profile/ResumeAiReview.tsx');
    const css=read('resources/css/pm-resume-assistant.css');
    assert.doesNotMatch(page,/qualityScore|pm-resume-quality|qualityChecks/);
    assert.match(page,/className="pm-resume-editor-column"/);
    assert.match(page,/pm-resume-builder-card pm-resume-editor[\s\S]*?<\/div>\s*<section className="pm-resume-editor-footer"[\s\S]*?<\/section>\s*<\/div>\s*<\/div>\s*<aside/);
    assert.match(css,/\.pm-resume-builder \.pm-resume-editor-footer \{[^}]*position:static;[^}]*background:transparent; border:0;/);
    assert.match(ai,/\{result===null&&toneOptions\}/);
    assert.match(ai,/\{result!==null&&toneOptions\}/);
    assert.doesNotMatch(ai,/Generate suggestion\$\{|Generate a suggestion to preview improved wording here/);
    assert.match(ai,/consent:approved,\.\.\.\(!metered\?\{accepted_max_credits:acceptedMax\}/);
    assert.match(ai,/className="pm-resume-tone-option" aria-pressed/);
});


test('live completeness reflects existing profile, imports and edits without marking groups as reviewed',()=>{
    const template={sections:privateResumeSections.map(s=>s.id),hiddenFields:{}};
    const identity={name:'Test User',email:'test@example.com'};
    const document={experience:[{title:'Company',subtitle:'Engineer'}],education:[{title:'University',subtitle:'Degree'}],skills:[{title:'Technical skills',description:'PHP'}]};
    const reviewed=[];
    assert.deepEqual(resumeCompleteGroups(identity,document,template,reviewed),['personal','experience','education','skills']);
    assert.deepEqual(reviewed,[]);
    assert.deepEqual(resumeCompleteGroups(identity,document,template,['additional']),['personal','experience','education','skills','additional']);
    assert.deepEqual(resumeCompleteGroups({name:'',email:''},{},template,[]),[]);
    assert.deepEqual(resumeCompleteGroups(identity,{...document,experience:[{title:'Company'}]},template,[]),['personal','education','skills']);
    assert.deepEqual(resumeCompleteGroups(identity,{...document,experience:[{title:'Company',subtitle:'Engineer'},{}]},template,[]),['personal','experience','education','skills']);
    assert.deepEqual(resumeCompleteGroups(identity,{...document,education:[{title:'University',subtitle:'Degree'},{description:'Incomplete entry'}]},template,['education']),['personal','experience','skills']);
    assert.deepEqual(resumeCompleteGroups(identity,document,{...template,sections:['education']},[]),['personal','education']);
    assert.deepEqual(resumeCompleteGroups(identity,{projects:[{technical:'Hidden only'}]},{...template,hiddenFields:{projects:['technical']}},[]),['personal']);
    assert.deepEqual(resumeCompleteGroups({name:'Test User',email:'invalid'},{},template,[]),[]);
    const page=read('resources/js/pages/account/ResumeAssistant.tsx');
    assert.match(page,/resumeCompleteGroups\(data, cv, template, completed\)/);
    assert.match(read('resources/js/components/profile/ResumeToolbar.tsx'),/aria-label="Résumé content completeness" max=\{total\} value=\{done\}/);
    assert.match(page,/\{toolbar\}<\/>\}\s*\{careerView === 'start'/);
});
test('split workspace shows two cards and preserves the paper and scroll regions',()=>{
    const css=read('resources/css/pm-resume-assistant.css');
    assert.match(css,/\.pm-resume-builder-card \{[^}]*border: 1px solid var\(--border\);[^}]*background: var\(--surface\)/);
    assert.match(css,/\.pm-resume-builder-grid \.pm-resume-builder-card \{ box-shadow:var\(--pm-guide-shadow\)/);
    assert.match(css,/\.pm-resume-paper-viewport \.pm-resume-paper \{ background:white; \}/);
    assert.match(css,/\.pm-resume-form-scroll \{ overflow:auto; min-height:0/);
});

test('full preview reuses document toolbar, and draft row has no cross or back icons',()=>{
    const page=read('resources/js/pages/account/ResumeAssistant.tsx');
    const preview=read('resources/js/components/profile/ResumeDraftPreview.tsx');
    assert.match(page,/fullscreen onFullscreen=\{\(\)=>setPreviewOnly\(false\)\}/);
    assert.match(preview,/Return to editor/);
    assert.match(preview,/onWordExport/);
    assert.doesNotMatch(page,/label="Cancel and return to profile"|label=\{`Previous step:/);
    assert.match(page,/>Save Draft<\/button>/);
    assert.match(page,/>Submit profile<\/button>/);
});
test('member and admin template galleries render real document blocks through shared thumbnail',()=>{
    const picker=read('resources/js/components/profile/ResumeTemplatePicker.tsx');
    const admin=read('resources/js/pages/admin/ResumeTemplates.tsx');
    const preview=read('resources/js/components/profile/ResumeDraftPreview.tsx');
    assert.match(picker,/<ResumeTemplateCatalogThumbnail template=\{template\}/);
    assert.match(admin,/<ResumeTemplateCatalogThumbnail template=\{template\}/);
    assert.match(preview,/ResumeTemplateThumbnail[\s\S]*buildBlocks\(data,document,template,14\)/);
    assert.doesNotMatch(picker,/<i\/>/);
    assert.match(admin,/resume-templates\/analyze/);
    assert.match(admin,/forceFormData: true/);
    assert.match(read('config/admin-access.php'),/admin.resume-templates.store.*resume_templates.upload/);
});


test('month pickers preserve unknown dates and recognize existing imported formats without guessing',()=>{
    assert.equal(resumeMonthValue('March 2026'),'2026-03');
    assert.equal(resumeMonthValue('Sept 2022'),'2022-09');
    assert.equal(resumeMonthValue('Sep. 2022'),'2022-09');
    assert.equal(resumeMonthValue('2025-03-18'),'2025-03');
    assert.equal(resumeMonthValue('2022'),'');
    assert.equal(resumeMonthValue('unknown'),'');
    assert.equal(resumeMonthValue('2022-13'),'');
    assert.equal(isCurrentResumePeriod('Current'),true);
    assert.equal(isCurrentResumePeriod('Present'),true);
    assert.equal(isCurrentResumePeriod('2025'),false);
    assert.deepEqual(splitEmploymentPeriod(joinEmploymentPeriod('2026-03','Present')),['2026-03','Present']);
    const fields=read('resources/js/components/profile/ResumeDocumentFields.tsx');
    const dates=read('resources/js/components/profile/ResumePeriodField.tsx');
    assert.match(fields,/section.id==='experience'\|\|section.id==='education'/);
    assert.equal((dates.match(/type="month"/g)||[]).length,2);
    assert.match(dates,/disabled=\{disabled\|\|current\}/);
    assert.match(dates,/Currently studying/);
    assert.match(dates,/Currently working here/);
});
test('step labels distinguish content completeness from saved review and inactive incomplete groups',()=>{
    const page=read('resources/js/pages/account/ResumeAssistant.tsx');
    const stepper=read('resources/js/components/profile/ResumeBuilderStepper.tsx');
    assert.match(page,/completed_groups:nextCompleted/);
    assert.match(stepper,/active === group.id \? 'In progress' : started.includes\(group.id\) \? 'Incomplete'/);
});
test('shared rewrite actions and gallery use a bounded sample renderer',()=>{
    const picker=read('resources/js/components/profile/ResumeTemplatePicker.tsx');
    const page=read('resources/js/pages/account/ResumeAssistant.tsx');
    const fields=read('resources/js/components/profile/ResumeDocumentFields.tsx');
    assert.match(page,/<ResumeRewriteActions/);
    assert.match(fields,/<ResumeRewriteActions/);
    const thumbnail=read('resources/js/components/profile/ResumeTemplateCatalogThumbnail.tsx');
    assert.doesNotMatch(picker,/requestAnimationFrame|thumbnailCount|Loading preview/);
    assert.match(picker,/const PAGE_SIZE = 6/);
    assert.match(picker,/visible.slice\(offset, offset \+ PAGE_SIZE\)/);
    assert.match(picker,/large && selected \? visibleResumeDocument\(document, selected\) : null/);
    assert.match(picker,/<ResumeDraftPreview data=\{data\} document=\{previewDocument\}/);
    assert.match(thumbnail,/memo\(function ResumeTemplateCatalogThumbnail/);
    assert.match(thumbnail,/visibleResumeDocument\(resumeTemplateSampleDocument, template\)/);
    assert.match(page,/document=\{committedPreviewCv\} template=\{template\} fullscreen/);
});

 test('sample gallery data is bounded, covers every allowed section and honors custom visibility',()=>{
    for (const section of privateResumeSections) {
        const rows=resumeTemplateSampleDocument[section.id];
        assert.equal(rows.length,1);
        assert.ok(Object.values(rows[0]).every(value=>value.length<=100));
    }
    const before=structuredClone(resumeTemplateSampleDocument);
    const projected=visibleResumeDocument(resumeTemplateSampleDocument,{sections:['experience','references'],hiddenFields:{experience:['soft']}});
    assert.equal(projected.experience[0].soft,undefined);
    assert.equal(projected.references[0].title,'Available on request');
    assert.deepEqual(projected.education,[]);
    assert.deepEqual(resumeTemplateSampleDocument,before);
});

test('admin reviews native DOCX before publication and keeps the bounded shared catalog',()=>{
    const admin=read('resources/js/pages/admin/ResumeTemplates.tsx');
    const request=read('app/Http/Requests/Admin/UploadResumeTemplateRequest.php');
    const controller=read('app/Http/Controllers/Admin/ResumeTemplateController.php');
    assert.match(admin,/accept="\.docx,application/);
    assert.match(admin,/onDrop=/);
    assert.match(admin,/Analyze & preview/);
    assert.match(admin,/Review template/);
    assert.match(admin,/Publish template/);
    assert.match(admin,/filtered\.slice\(currentPage \* PAGE_SIZE/);
    assert.match(request,/extensions:docx/);
    assert.match(request,/resume_templates\.publish/);
    assert.match(controller,/\$engine->analyze\(/);
    assert.match(read('config/admin-access.php'),/admin.resume-templates.analyze.*resume_templates.upload/);
});

test('native upload and rendering have no preset fallback, no manual section mapping and no JSON upload',()=>{
    const admin=read('resources/js/pages/admin/ResumeTemplates.tsx');
    const controller=read('app/Http/Controllers/Admin/ResumeTemplateController.php');
    const preview=read('resources/js/components/profile/ResumeDraftPreview.tsx');
    const thumb=read('resources/js/components/profile/ResumeTemplateCatalogThumbnail.tsx');
    const renderer=read('app/Services/Resume/NativeWordRender.php');
    const exportPhp=read('app/Domain/Identity/Services/ResumeExport.php');
    assert.doesNotMatch(admin,/toggleSection|Layout style|Example JSON/);
    assert.match(admin,/rights_confirmed/);
    assert.doesNotMatch(controller,/fromText\(|fromJson\(/);
    assert.match(controller,/template\.docx/);
    assert.match(preview,/style === 'native-word'\) return <NativeResumePreview/);
    assert.match(thumb,/nativeTemplateAsset\(template.id, 'thumbnail', admin\)/);
    assert.match(renderer,/Cache::lock/);
    assert.match(exportPhp,/NativeWordRender::class/);
});
