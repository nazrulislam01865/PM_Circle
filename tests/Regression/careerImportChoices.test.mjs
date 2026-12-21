import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { resumeImportChoices as review, applyResumeImportChoices as apply } from '../../resources/js/components/profile/resumeImportChoices.ts';
const current = { name:'Ari', role:'Engineer', email:'verified@example.test' };
const job = { title:'North', subtitle:'Lead', period:'2022', location:'Dhaka', description:'Led delivery' };
const base = { experience:[job], phone:'01', projects:[] };
test('blank and noneditable fields skip review; verified email cannot be overwritten',()=>{
 const rows=review({fields:{email:'other@example.test',location:'   ',company:'Studio'},document:{phone:'',github:'new'}},current,base);
 assert.deepEqual(rows.map(x=>x.key),['basic:company','contact:github']);
 const out=apply(current,base,rows,new Set(rows.map(x=>x.key)));
 assert.equal(out.fields.email,current.email);assert.equal(out.fields.company,'Studio');assert.equal(out.document.github,'new');
});
test('available items are the only default picks; a conflict requires explicit selection',()=>{
 const rows=review({fields:{role:'Head of engineering',name:'   ARI   '},document:{phone:'02',projects:[{title:'Launch'}]}},current,base);
 assert.deepEqual(rows.map(x=>x.state),['duplicate','conflict','conflict','available']);
 const selected=new Set(rows.filter(x=>x.state==='available').map(x=>x.key));const out=apply(current,base,rows,selected);
 assert.equal(out.fields.role,current.role);assert.equal(out.document.phone,base.phone);assert.deepEqual(out.document.projects,[{title:'Launch'}]);
 selected.add('basic:role');assert.equal(apply(current,base,rows,selected).fields.role,'Head of engineering');
 assert.equal(current.role,'Engineer');assert.equal(base.projects.length,0);
});
test('record collision keeps existing omitted fields; duplicate source rows are ignored',()=>{
 const row={title:'North',subtitle:'Lead',period:'2022',description:'Updated',location:''};
 const rows=review({fields:{},document:{experience:[row,{...row}]}},current,base);
 assert.deepEqual(rows.map(x=>x.state),['conflict','duplicate']);
 const out=apply(current,base,rows,new Set(rows.map(x=>x.key)));assert.deepEqual(out.document.experience,[{...job,description:'Updated'}]);assert.deepEqual(base.experience,[job]);
});
test('ambiguous match never guesses which existing role to overwrite',()=>{
 const doc={experience:[job,{...job,description:'Other'}]};
 const [r]=review({fields:{},document:{experience:[{...job,description:'New'}]}},current,doc);
 assert.equal(r.state,'ambiguous');assert.equal(r.match,-1);assert.deepEqual(apply(current,doc,[r],new Set([r.key])).document,doc);
});
test('existing record cap never truncates data; multiple new selections over capacity are atomic',()=>{
 const items=Array.from({length:20},(_,i)=>({title:'P'+i}));
 const input={fields:{},document:{projects:[{title:'X'},{title:'Y'}]}};
 const full=review(input,current,{projects:items});assert.deepEqual(full.map(x=>x.state),['full','full']);
 const almost={projects:items.slice(0,19)}, rows=review(input,current,almost);
 assert.throws(()=>apply(current,almost,rows,new Set(rows.map(x=>x.key))),/Up to 20/);assert.equal(almost.projects.length,19);
});

test('plain-text export honors selected sections and preserves readable user text without HTML rendering',async()=>{
 const source=new URL('../../resources/js/components/profile/resumePlainText.ts',import.meta.url);
 const schema=new URL('./resumeFieldSchema.ts',source).href;
 const module=ts.transpileModule(readFileSync(source,'utf8').replaceAll(/(['"])\.\/resumeFieldSchema\1/g, JSON.stringify(schema)),{compilerOptions:{module:ts.ModuleKind.ESNext}}).outputText;
 const {resumePlainText}=await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
 const template={basicFields:['name','summary'],sections:['experience'],hiddenFields:{experience:['location']}};
 const text=resumePlainText({...current,summary:'Teams & schedules',location:'Private city'}, {experiences:[],experience:[{...job, description:'Expanded <literal> notes'}],projects:[{title:'Private project'}]}, template);
 assert.match(text,/Ari\nverified@example.test/);assert.match(text,/Teams & schedules/);assert.match(text,/Work Experience\nNorth/);assert.match(text,/Expanded <literal> notes/);
 assert.doesNotMatch(text,/Dhaka|Private project|Private city/);
});
