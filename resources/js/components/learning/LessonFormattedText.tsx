import { applicationUrl } from '@/lib/application-url';
import { paragraphFormat, paragraphStyle } from './readingFormattingRanges';
import { Fragment, type ReactNode } from 'react';
import { inlinePieces, richLine, contentBoxLines, contentBoxStyle, decorationFromClasses, decorationStyle } from './readingFormattingRanges';

// Render only the restricted formatting vocabulary. React escapes every text node.
function inline(text:string):ReactNode[] {
    return inlinePieces(text).filter(piece=>!piece.markup).map(piece=>{
        if(piece.image)return <img key={piece.start} className="pm-rich-image" src={applicationUrl(piece.image.url)} alt={piece.image.alt} style={{width:`${piece.image.width}%`}} loading="lazy"/>;
        let content:ReactNode=piece.text;
        if(piece.classes.includes('pm-reading-bold'))content=<strong>{content}</strong>;
        if(piece.classes.includes('pm-reading-italic'))content=<em>{content}</em>;
        if(piece.classes.includes('pm-reading-underline'))content=<u>{content}</u>;
        if(piece.classes.includes('pm-reading-strike'))content=<s>{content}</s>;
        if(piece.classes.includes('pm-reading-sup'))content=<sup>{content}</sup>;
        if(piece.classes.includes('pm-reading-sub'))content=<sub>{content}</sub>;
        const size=piece.classes.filter(name=>name.startsWith('pm-rich-size-')).at(-1);
        return <span key={piece.start} className={size} style={decorationStyle(decorationFromClasses(piece.classes))}>{content}</span>;
    });
}
function renderLines(lines:string[]) {
    const result:ReactNode[]=[];
    for(let i=0;i<lines.length;) {
        const line=richLine(lines[i]),key=i;const paragraph=paragraphFormat(line.text);const style=paragraphStyle(paragraph.align,paragraph.indent);
        if(line.kind==='h3'||line.kind==='h4'){result.push(line.kind==='h4'?<h4 key={key} style={style}>{inline(paragraph.text)}</h4>:<h3 key={key} style={style}>{inline(paragraph.text)}</h3>);i++;continue;}
        if(line.kind==='ol'||line.kind==='ul'){const list:ReactNode[]=[];while(i<lines.length&&richLine(lines[i]).kind===line.kind){const item=paragraphFormat(richLine(lines[i]).text);list.push(<li key={i} style={paragraphStyle(item.align,item.indent)}>{inline(item.text)}</li>);i++;}result.push(line.kind==='ol'?<ol key={key}>{list}</ol>:<ul key={key}>{list}</ul>);continue;}
        if(paragraph.marker){result.push(<p key={key} style={style}>{inline(paragraph.text)}</p>);i++;continue;}
        const text:string[]=[];while(i<lines.length&&richLine(lines[i]).kind==='p'&&!paragraphFormat(richLine(lines[i]).text).marker){text.push(lines[i]);i++;}
        if(text.join('\n').trim())result.push(<p key={key}>{inline(text.join('\n'))}</p>);
    }
    return result;
}
export function LessonFormattedText({text}:{text:string}) {
    const groups:{decoration?:string;lines:string[]}[]=[];
    for(const line of contentBoxLines(text)){
        const box=line,last=groups.at(-1);
        const clean=line.prefix+box.text;
        if(last&&last.decoration===box.decoration)last.lines.push(clean);
        else groups.push({decoration:box.decoration,lines:[clean]});
    }
    return <div className="pm-lesson-formatted-text">{groups.map((group,index)=>group.decoration?<div key={index} className="pm-rich-content-box pm-lesson-formatted-text" style={contentBoxStyle(group.decoration)}>{renderLines(group.lines)}</div>:<Fragment key={index}>{renderLines(group.lines)}</Fragment>)}</div>;
}
