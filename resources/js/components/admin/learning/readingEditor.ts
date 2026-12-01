type ReadingPart = {heading:string;body:string};
export function readingEditorText(lesson:{body:string;reading_sections?:ReadingPart[];_readingDraft?:string}):string {
    return lesson._readingDraft ?? (lesson.reading_sections?.length ? lesson.reading_sections.map(part=>`## ${part.heading}\n${part.body}`).join('\n\n') : lesson.body);
}

/** Headings become the existing section anchors. Other formatting remains in the body. */
export function readingEditorPatch(text:string) {
    const sections:ReadingPart[]=[];
    let heading:string|null=null;let lines:string[]=[];
    const flush=()=>{const body=lines.join('\n').trim();if(heading!==null||body)sections.push({heading:heading??'Reading',body});lines=[];};
    for(const line of text.split(/\r?\n/)) {
        if(/^## (.*)$/.test(line)){flush();heading=line.slice(3).trim();}else lines.push(line);
    }
    if(heading===null)return {_readingDraft:text,reading_formatted:true,reading_sections:undefined,body:text};
    flush();
    return {_readingDraft:text,reading_formatted:true,reading_sections:sections,body:sections.map(part=>`${part.heading}\n${part.body}`).join('\n\n')};
}
