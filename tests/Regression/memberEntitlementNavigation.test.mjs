import test from 'node:test';
import assert from 'node:assert/strict';
import { memberRouteAllowed, memberCourseAllowed } from '../../resources/js/components/dashboard/memberAccess.ts';
import { memberSidebarGroups } from '../../resources/js/components/dashboard/memberSidebarNavigation.ts';

const access = { examSimulator:false, examSample:true, resume:true, interview:false, interviewResults:true, activity:false, insights:false, courseBrowse:true, learningProgress:false, certificate:true, courseTiers:['free'], community:true, trends:false, daily:true };
test('free member does not enter public exam catalog or paid workspace', () => {
    for (const path of ['/simulators','/home/exam-simulator/pmp','/exams/pmp','/home/exams/scrum','/exams/pmp/enter']) assert.equal(memberRouteAllowed(access,path),false,path);
    assert.equal(memberRouteAllowed(access,'/home/exams/pmp/sample'),true);
    assert.equal(memberRouteAllowed({...access,examSimulator:true},'/exams/pmp'),true);
    assert.equal(memberRouteAllowed({...access,examSample:false},'/exams/pmp/sample'),false);
});
test('every course tier uses the server entitlement, including legacy paid tier', () => {
    assert.equal(memberCourseAllowed(access,'free'),true);
    assert.equal(memberCourseAllowed(access,'paid'),false);
    assert.equal(memberCourseAllowed({...access,courseTiers:['plus']},'paid'),true);
    assert.equal(memberCourseAllowed({...access,courseTiers:['plus']},'free'),false);
    assert.equal(memberCourseAllowed({...access,courseTiers:['plus']},'pro'),false);
});
test('independent navigation flags and mounted aliases', () => {
    assert.equal(memberRouteAllowed(access,'/home/dashboard/learning?tab=my-learning'),false);
    assert.equal(memberRouteAllowed(access,'/learning/my-learning'),false);
    assert.equal(memberRouteAllowed(access,'/dashboard/learning'),true);
    assert.equal(memberRouteAllowed(access,'/dashboard/learning/certificates/abc'),true);
    assert.equal(memberRouteAllowed(access,'/dashboard/features/achievements'),false);
    assert.equal(memberRouteAllowed(access,'/interview-preparation'),false);
    assert.equal(memberRouteAllowed(access,'/interview-preparation/results'),true);
    assert.equal(memberRouteAllowed(access,'/settings/profile?tab=assistant'),true);
    assert.equal(memberRouteAllowed(access,'/pm-trends'),false);
});
test('member course and resume sidebar uses actual protected routes', () => {
    const items = memberSidebarGroups.flatMap(g=>g.items).flatMap(i=>i.children??[i]);
    assert.equal(items.find(i=>i.id==='courses').href,'/dashboard/learning');
    assert.equal(items.find(i=>i.id==='learning').href,'/dashboard/learning/my-learning');
    assert.equal(items.find(i=>i.id==='resume').href,'/dashboard/resume-assistant');
});
