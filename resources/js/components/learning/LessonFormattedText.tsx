import type { ReactNode } from 'react';

// Only the formats offered by the course editor are supported. React escapes all
// text, and neither HTML nor URLs are interpreted. Reading-body offsets are unchanged.
function inline(text:string):ReactNode[] {
    return text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g).map((part,index)=>part.startsWith('**')&&part.endsWith('**')&&part.length>4?<strong key={index}>{part.slice(2,-2)}</strong>:part.startsWith('*')&&part.endsWith('*')&&part.length>2?<em key={index}>{part.slice(1,-1)}</em>:part);
}
export function LessonFormattedText({text}:{text:string}) {
    const lines=text.split(/\r?\n/);const result:ReactNode[]=[];
    for(let i=0;i<lines.length;) {
        const line=lines[i],key=i;
        if(/^###? /.test(line)){result.push(line.startsWith('### ')?<h4 key={key}>{inline(line.slice(4))}</h4>:<h3 key={key}>{inline(line.slice(3))}</h3>);i++;continue;}
        const ordered=/^\d+\. /.test(line),bullets=/^- /.test(line);
        if(ordered||bullets){const list:ReactNode[]=[];const pattern=ordered?/^\d+\. /:/^- /;while(i<lines.length&&pattern.test(lines[i])){list.push(<li key={i}>{inline(lines[i].replace(pattern,''))}</li>);i++;}result.push(ordered?<ol key={key}>{list}</ol>:<ul key={key}>{list}</ul>);continue;}
        const paragraph:string[]=[];while(i<lines.length&&!/^###? |^- |^\d+\. /.test(lines[i])){paragraph.push(lines[i]);i++;}
        if(paragraph.join('\n').trim())result.push(<p key={key}>{inline(paragraph.join('\n'))}</p>);
    }
    return <div className="pm-lesson-formatted-text">{result}</div>;
}
