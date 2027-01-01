import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../../resources/js/components/profile/ResumeImportReview.tsx', import.meta.url), 'utf8');
// Only the row helpers: everything before the component, with the section list stubbed.
const helpers = source.slice(source.indexOf('const scalars'), source.indexOf('const status'));
const code = ts.transpileModule(`const privateResumeSections=[{id:'skills',title:'Skills'}];\n${helpers}`, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { importRows, importSource } = await import('data:text/javascript,' + encodeURIComponent(code));

test('skill categories stay section rows and keep their text', () => {
    const skills = [{ title: 'Technical', description: 'Jira, SQL' }];
    const rows = importRows({ skills: 'Planning' }, { skills });
    assert.deepEqual(rows.map((row) => row.kind), ['skillList', 'skills']);
    const rebuilt = importSource(rows);
    assert.equal(rebuilt.fields.skills, 'Planning');
    assert.deepEqual(rebuilt.document.skills, skills);
    assert.deepEqual([...rebuilt.keys.values()], ['basic:skills', 'entry:skills:0']);
});
