import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inlinePieces, plainFormattedText, readingFormattingRanges, richFontSizes, richLine, preserveRichTextSource } from '../../resources/js/components/learning/readingFormattingRanges.ts';
import { readingEditorPatch } from '../../resources/js/components/admin/learning/readingEditor.ts';
const read = path => readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');

test('legacy and visual formats render without displaying their internal markers',()=>{
    const value='**Legacy bold** and *italic*; [size=24][b][i]Large bold italic[/i][/b][/size]';
    assert.equal(plainFormattedText(value),'Legacy bold and italic; Large bold italic');
    const part=inlinePieces(value).find(item=>item.text==='Large bold italic');
    assert.deepEqual(part.classes,['pm-reading-bold','pm-reading-italic','pm-rich-size-24']);
    assert.equal(plainFormattedText('***Both***'),'Both');
    assert.equal(plainFormattedText('\\*literal\\* \\[b]tag\\[/b]'),' *literal* [b]tag[/b]'.trim());
    assert.equal(plainFormattedText('<img src=x onerror=alert(1)>'),'<img src=x onerror=alert(1)>');
    assert.equal(plainFormattedText('[size=999]not allowed[/size]'),'[size=999]not allowed[/size]');
    assert.equal(richLine('## Heading').kind,'h3');
    assert.equal(richLine('\\## literal').kind,'p');
    assert.equal(preserveRichTextSource('**Old**\nParagraph','[b]Old[/b]\nParagraph','[b]Old[/b]\nNew paragraph'),'**Old**\nNew paragraph');
});

test('formatted reading retains canonical offsets and heading order',()=>{
    const {body,reading_sections}=readingEditorPatch('## First\n😀 [size=24][b]Large[/b][/size]\n\n## Second\nContent');
    assert.deepEqual(reading_sections.map(part=>part.heading),['First','Second']);
    const chars=Array.from(body);const ranges=readingFormattingRanges(body);
    assert.ok(ranges.some(range=>range.className==='pm-rich-size-24'&&chars.slice(range.start,range.end).join('')==='Large'));
    assert.ok(ranges.some(range=>range.className==='pm-reading-bold'&&chars.slice(range.start,range.end).join('')==='Large'));
    assert.equal(plainFormattedText(body),'First\n😀 Large\n\nSecond\nContent');
});

test('all shared rich editors use live visual formatting and allowlisted font sizes',()=>{
    const field=read('resources/js/components/admin/learning/LessonFormatField.tsx');
    const dom=read('resources/js/components/admin/learning/richTextEditorDom.ts');
    assert.match(field,/contentEditable suppressContentEditableWarning/);
    assert.doesNotMatch(field,/<textarea/);
    assert.match(field,/execute\('fontSize'/);
    assert.match(field,/getData\('text\/plain'\)/);
    assert.match(field,/onDrop=\{event=>event.preventDefault\(\)\}/);
    assert.match(dom,/createTextNode\(piece.text\)/);
    assert.doesNotMatch(dom,/\.innerHTML\s*=/);
    const css=read('resources/css/pm-course-workspace.css');
    for(const size of richFontSizes)assert.ok(css.includes(`.pm-lesson-reading-text .pm-rich-size-${size}`));
});

test('optional image and video are passed into the shared reading card in both views',()=>{
    for(const path of ['resources/js/pages/learning/Lesson.tsx','resources/js/components/admin/learning/DraftLessonPreview.tsx']){
        const page=read(path);
        assert.match(page,/const media=[^\n]+<video[^\n]+<LessonImage[^\n]+:undefined;/);
        assert.match(page,/<LessonReading [^\n]+media=\{media\}\/>/);
    }
    const reading=read('resources/js/components/learning/LessonReading.tsx');
    assert.match(reading,/exampleIndex=sections.findIndex\(group=>group.example!==undefined\)/);
    assert.ok(reading.indexOf('{!hasReading&&mediaContent}')<reading.indexOf('{lesson.learning_outcome&&'));
    assert.match(reading,/\{index===exampleIndex&&mediaContent\}\{group.box\?<span className="pm-rich-content-box"[\s\S]*?:group.example===undefined\?content:<span className="pm-lesson-worked-example">/);
    assert.ok(reading.indexOf('{hasReading&&exampleIndex===-1&&mediaContent}')<reading.indexOf('{lesson.references&&'));
    assert.match(reading,/readingRangeText\(range,mediaRef.current\)/);
    assert.match(reading,/readingRangeText\(prefix,mediaRef.current\)/);
    const css=read('resources/css/pm-course-workspace.css');
    assert.match(css,/\.pm-lesson-main \.pm-lesson-player \{[^}]*max-height: min\(20rem, 45vh\)/);
    assert.match(css,/\.pm-lesson-image \{[^}]*max-height:min\(20rem, 45vh\)/);
    assert.match(css,/\.pm-lesson-reading-media:empty \{ display:none; \}/);
});
