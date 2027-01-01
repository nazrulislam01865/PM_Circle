import { privateResumeSections, type ResumeDocument, type ResumeEntry } from './resumeFieldSchema';
import type { ResumeFields } from './ResumeDraftPreview';
import type { resumeImportChoices } from './resumeImportChoices';

const scalars = {name:'Name',role:'Role',company:'Company',location:'Location',summary:'Summary',period:'Employment period',responsibilities:'Responsibilities',skillList:'Skill list',degree:'Degree',institution:'Institution',certification:'Certification'} as const;
const contacts = {headline:'Headline',phone:'Phone',portfolio:'Portfolio',github:'GitHub',linkedin:'LinkedIn'} as const;
const sections = Object.fromEntries(privateResumeSections.map(s=>[s.id,s.title])) as Record<string,string>;
const entryLabels: Record<string,string> = {title:'Title',subtitle:'Subtitle',location:'Location',period:'Period',description:'Description',courses:'Courses',technical:'Technical skills',soft:'Soft skills',team:'Team',employment_type:'Employment type'};

export type ImportRow = { id: number; kind: string; value: string; entry: ResumeEntry; add: boolean };
type Choice = ReturnType<typeof resumeImportChoices>[number];

// The single skills text box shares its field name with the Skills section, so its rows go by another kind.
const fieldOf = (kind: string) => kind === 'skillList' ? 'skills' : kind;

const isScalar = (kind: string) => kind in scalars || kind in contacts;

/** One editable row for every value the extraction found. */
export function importRows(fields: Partial<ResumeFields>, doc: Partial<ResumeDocument>): ImportRow[] {
    const rows: ImportRow[] = [];
    const push = (kind: string, value: string, entry: ResumeEntry = {}) => rows.push({id:rows.length,kind,value,entry,add:false});
    for (const key of Object.keys(scalars)) { const v=fields[fieldOf(key) as keyof ResumeFields]; if (v?.trim()) push(key,v); }
    for (const key of Object.keys(contacts)) { const v=doc[key as keyof typeof contacts]; if (v?.trim()) push(key,v); }
    for (const s of privateResumeSections) for (const entry of doc[s.id] ?? []) push(s.id,'',{...entry});
    return rows;
}

/** Rebuilds the extraction shape from the rows, and gives each row the key of its choice. */
export function importSource(rows: ImportRow[]) {
    const fields: Record<string,string> = {}, document: Record<string,unknown> = {}, keys = new Map<number,string>();
    for (const row of rows) {
        if (row.kind in scalars) { fields[fieldOf(row.kind)]=row.value; keys.set(row.id,'basic:'+fieldOf(row.kind)); }
        else if (row.kind in contacts) { document[row.kind]=row.value; keys.set(row.id,'contact:'+row.kind); }
        else { const list=(document[row.kind] ??= []) as ResumeEntry[]; keys.set(row.id,`entry:${row.kind}:${list.length}`); list.push(row.entry); }
    }
    return { fields: fields as Partial<ResumeFields>, document: document as Partial<ResumeDocument>, keys };
}

function remap(row: ImportRow, kind: string): ImportRow {
    const text = isScalar(row.kind) ? row.value : row.entry.title || row.entry.description || '';
    return {...row, kind, add:false, value:isScalar(kind)?text:'', entry:isScalar(kind)?{}:isScalar(row.kind)?{title:text}:row.entry};
}

const status = (choice?: Choice) => !choice ? ['Nothing to add',''] : ({available:['New','is-ready'],conflict:['Differs from your draft',''],duplicate:['Already in your draft',''],ambiguous:['Several matches',''],full:['Entry limit reached','']} as const)[choice.state];

type Props = {
    fileName: string; rows: ImportRow[]; onRows: (rows: ImportRow[]) => void; choices: Choice[]; keys: Map<number,string>;
    warnings: string[]; sourceText: string; creditsCharged?: number; busy: boolean; error: string;
    onApply: () => void; onAnother: () => void; onBack: () => void;
};

export function ResumeImportReview({fileName,rows,onRows,choices,keys,warnings,sourceText,creditsCharged,busy,error,onApply,onAnother,onBack}: Props) {
    const change = (id: number, next: (row: ImportRow) => ImportRow) => onRows(rows.map(row=>row.id===id?next(row):row));
    const selected = rows.filter(row=>row.add && ['available','conflict'].includes(choices.find(c=>c.key===keys.get(row.id))?.state??'')).length;
    return <section className="career-panel career-import-entry" aria-labelledby="career-review-title">
        <div className="career-between"><div><h2 id="career-review-title">Review extracted data</h2><p>{fileName} · {rows.length} rows to verify</p></div><button type="button" className="career-secondary" disabled={busy} onClick={onAnother}>Import another</button></div>
        <p>Compare with your draft, fix field mapping and choose which values to add or replace. Existing matches are skipped by default. Your saved profile is not changed.</p>
        {typeof creditsCharged === 'number' && <p>AI credits used: {creditsCharged}</p>}
        {warnings.map((warning,i)=><p key={i}>{warning}</p>)}
        {!rows.length && <p role="status">No supported details were found. Import another file or paste the text.</p>}
        {rows.map((row,index)=>{
            const choice=choices.find(c=>c.key===keys.get(row.id));
            const [label,tone]=status(choice);
            const allowed=choice?.state==='available'||choice?.state==='conflict';
            const entryKeys=[...new Set(['title','subtitle','period','description',...Object.keys(row.entry)])].filter(k=>k in entryLabels) as (keyof ResumeEntry)[];
            return <fieldset className="career-import-row" key={row.id} disabled={busy}>
                <legend>Row {index+1} · {scalars[row.kind as keyof typeof scalars] ?? contacts[row.kind as keyof typeof contacts] ?? sections[row.kind]}</legend>
                <div>
                    <label>Map to resume field<select className="pm-input" value={row.kind} onChange={e=>change(row.id,r=>remap(r,e.target.value))}>{Object.entries({...scalars,...contacts,...sections}).map(([value,name])=><option key={value} value={value}>{name}</option>)}</select></label>
                    {isScalar(row.kind)
                        ? <label>Value<textarea className="pm-textarea" rows={row.kind==='summary'||row.kind==='responsibilities'?4:1} value={row.value} onChange={e=>{const value=e.target.value;change(row.id,r=>({...r,value}));}}/></label>
                        : entryKeys.map(key=><label key={key}>{entryLabels[key]}{key==='description'||key==='courses'
                            ? <textarea className="pm-textarea" rows={3} value={row.entry[key]??''} onChange={e=>{const value=e.target.value;change(row.id,r=>({...r,entry:{...r.entry,[key]:value}}));}}/>
                            : <input className="pm-input" value={row.entry[key]??''} onChange={e=>{const value=e.target.value;change(row.id,r=>({...r,entry:{...r.entry,[key]:value}}));}}/>}</label>)}
                </div>
                <div className="career-reviewbox">
                    <span className={'career-tag '+tone}>{label}</span>
                    {choice?.previous && <p><b>Current draft:</b> {choice.previous}</p>}
                    <label>Import decision<select className="pm-input" aria-label={`Import decision for row ${index+1}`} value={row.add&&allowed?'add':'skip'} onChange={e=>{const add=e.target.value==='add';change(row.id,r=>({...r,add}));}}>
                        <option value="skip">Skip</option>
                        {allowed && <option value="add">{choice?.state==='conflict'?'Replace':'Add'}</option>}
                    </select></label>
                </div>
            </fieldset>;
        })}
        <details><summary>Original text</summary><pre className="career-source-text">{sourceText}</pre></details>
        {error && <p role="alert" className="pm-error">{error}</p>}
        <div className="career-actions"><button type="button" className="career-primary" disabled={busy||!selected} onClick={onApply}>Review selected changes</button><button type="button" className="career-secondary" disabled={busy} onClick={onBack}>Back to start</button></div>
    </section>;
}
