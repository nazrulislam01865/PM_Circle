import { readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
const dir=path.resolve(process.argv[2] || 'public/build');
const manifest=JSON.parse(readFileSync(path.join(dir,'manifest.json'),'utf8'));
function audit(styles) {
    const seen=new Set(), files=new Set();
    function visit(key) {
        if(seen.has(key)) return;
        seen.add(key);
        const item=manifest[key];
        if(!item) throw new Error(`Missing manifest entry ${key}`);
        files.add(item.file);
        for(const css of item.css || []) files.add(css);
        for(const next of item.imports || []) visit(next);
    }
    for(const key of ['resources/js/app.tsx','resources/js/pages/public/Home.tsx',styles]) visit(key);
    const report={js:{files:0,raw:0,gzip:0},css:{files:0,raw:0,gzip:0}};
    for(const asset of files) {
        const type=asset.endsWith('.css')?'css':/\.m?js$/.test(asset)?'js':null;
        if(!type) continue;
        const file=path.join(dir,asset);
        report[type].files++; report[type].raw+=statSync(file).size; report[type].gzip+=gzipSync(readFileSync(file)).length;
    }
    return report;
}
const full=audit('resources/css/app.css');
const guest=audit('resources/css/homepage.css');
console.log('PHASE4_ASSETS '+JSON.stringify({full,guest,budget:{js:450000,css:250000}}));
const passed=guest.js.raw<=450000 && guest.css.raw<=250000;
console.log('G4_ASSET_BUDGET '+(passed?'PASS':'FAIL'));
if(!passed) process.exitCode=1;
