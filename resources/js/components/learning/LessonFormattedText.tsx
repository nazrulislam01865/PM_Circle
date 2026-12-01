import type { ReactNode } from 'react';
import { inlinePieces, richLine } from './readingFormattingRanges';

// Render only the restricted formatting vocabulary. React escapes every text node.
function inline(text:string):ReactNode[] {
    return inlinePieces(text).filter(piece=>!piece.markup).map(piece=>{
        let content:ReactNode=piece.text;
        if(piece.classes.includes('pm-reading-bold'))content=<strong>{content}</strong>;
        if(piece.classes.includes('pm-reading-italic'))content=<em>{content}</em>;
        const size=piece.classes.filter(name=>name.startsWith('pm-rich-size-')).at(-1);
        return <span key={piece.start} className={size}>{content}</span>;
    });
}
export function LessonFormattedText({text}:{text:string}) {
    const lines=text.split(/\r?\n/);const result:ReactNode[]=[];
    for(let i=0;i<lines.length;) {
        const line=richLine(lines[i]),key=i;
        if(line.kind==='h3'||line.kind==='h4'){result.push(line.kind==='h4'?<h4 key={key}>{inline(line.text)}</h4>:<h3 key={key}>{inline(line.text)}</h3>);i++;continue;}
        if(line.kind==='ol'||line.kind==='ul'){const list:ReactNode[]=[];while(i<lines.length&&richLine(lines[i]).kind===line.kind){list.push(<li key={i}>{inline(richLine(lines[i]).text)}</li>);i++;}result.push(line.kind==='ol'?<ol key={key}>{list}</ol>:<ul key={key}>{list}</ul>);continue;}
        const paragraph:string[]=[];while(i<lines.length&&richLine(lines[i]).kind==='p'){paragraph.push(lines[i]);i++;}
        if(paragraph.join('\n').trim())result.push(<p key={key}>{inline(paragraph.join('\n'))}</p>);
    }
    return <div className="pm-lesson-formatted-text">{result}</div>;
}
