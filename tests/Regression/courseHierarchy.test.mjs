import assert from 'node:assert/strict';
import test from 'node:test';
import { adoptModules, projectModules, newLesson } from '../../resources/js/components/admin/learning/courseHierarchy.ts';
import { orderedTakeaways } from '../../resources/js/components/learning/lessonTakeawayOrder.ts';

const modules = [{module_id:'m1',title:'First',topics:[]},{module_id:'m2',title:'Second',topics:[]}];
const lessons = [{lesson_id:'l1',module_id:'m1',uid:'saved-1',title:'One',body:'Reading one'},{lesson_id:'l2',module_id:'m2',uid:'saved-2',title:'Two',body:'Reading two'}];
test('Module rename and reorder preserve lesson and attachment identities',()=>{
    const result = projectModules([modules[1],{...modules[0],title:'Renamed'}],lessons);
    assert.deepEqual(result.lessons.map(l=>l.lesson_id),['l2','l1']);
    assert.equal(result.lessons[1].section_title,'Renamed');
    assert.equal(result.lessons[1].uid,'saved-1');
    assert.equal(result.lessons[1].body,'Reading one');
    assert.deepEqual(result.outline[1].topics,['One']);
});
test('Moving a lesson projects its new module without copying reading data',()=>{
    const result=projectModules(modules,[{...lessons[0],module_id:'m2'},lessons[1]]);
    assert.deepEqual(result.outline.map(m=>m.topics),[[],['One','Two']]);
    assert.equal(result.lessons[0].uid,'saved-1');
});
test('Matching legacy drafts recover original source IDs when present',()=>{
    const result=adoptModules([{title:'First',topics:['One']}],[{uid:'saved-1',title:'One',section_title:'First',topic_title:'One'}],{'saved-1':{lessonId:'l1',moduleId:'m1'}});
    assert.equal(result.outline[0].module_id,'m1');
    assert.equal(result.lessons[0].lesson_id,'l1');
    assert.equal(result.lessons[0].uid,'saved-1');
});
test('Legacy courses with independent topics remain unchanged',()=>{
    const outline=[{title:'First',topics:['Topic']}];
    const lessons=[{uid:'saved-1',title:'One',section_title:'First',topic_title:'Topic'}];
    assert.deepEqual(adoptModules(outline,lessons),{outline,lessons});
});
test('New lessons carry a unique identity and empty reading content',()=>{
    const a=newLesson(modules[0]); const b=newLesson(modules[0]);
    assert.notEqual(a.lesson_id,b.lesson_id);
    assert.equal(a.module_id,'m1');
    assert.equal(a.lesson_type,'reading');
    assert.equal(a.body,'');
});
test('Takeaway presentation preserves explicitly chosen order',()=>{
    assert.deepEqual(orderedTakeaways(['application','takeaway']),['application','takeaway','example']);
    assert.deepEqual(orderedTakeaways(),['takeaway','example','application']);
});

test('Takeaway table keeps legacy text and treats new empty rows as authoritative', async()=>{
    const {lessonTakeawayRows}=await import('../../resources/js/components/learning/lessonTakeawayOrder.ts');
    assert.deepEqual(lessonTakeawayRows({takeaway:'Definition text',example:'Example text',when_to_apply:'Apply when ready'}),[
        {type:'definition',topic:'',remember:'Definition text'},
        {type:'example',topic:'',remember:'Example text'},
        {type:'when_to_apply',topic:'',remember:'Apply when ready'},
    ]);
    const rows=[{type:'idea',topic:'First idea',remember:'First detail'},{type:'idea',topic:'Second idea',remember:'Second detail'}];
    assert.deepEqual(lessonTakeawayRows({takeaway_rows:rows,takeaway:'Old value'}),rows);
    assert.deepEqual(lessonTakeawayRows({takeaway_rows:[],takeaway:'Old value'}),[]);
});
