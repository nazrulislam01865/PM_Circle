import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
// Vite already requires PostCSS. Resolve from Vite's package to avoid a new dependency.
const postcss = (() => {
    try { return createRequire(require.resolve('vite/package.json'))('postcss'); }
    catch { return require('postcss'); }
})();
const ts = require('typescript');
const root = fileURLToPath(new URL('../../', import.meta.url));
const jsRoot = path.join(root, 'resources/js');
const guestRoots = ['resources/js/app.tsx', 'resources/js/pages/public/Home.tsx', 'resources/views/app.blade.php', 'resources/views/initial-loading.blade.php'];
const classTokens = text => new Set(text.match(/\bpm-[a-zA-Z0-9_-]+/g) ?? []);
const sourceFiles = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : /\.(tsx?|jsx?|json|blade\.php)$/.test(file) ? [file] : [];
});
function resolveLocal(from, name) {
    if (!name.startsWith('.') && !name.startsWith('@/')) return null;
    const candidate = name.startsWith('@/') ? path.join(jsRoot, name.slice(2)) : path.resolve(path.dirname(from), name);
    const base = candidate.replace(/\.(m?js|jsx)$/, '');
    for (const file of [candidate, ...['.tsx','.ts','.js','.jsx','.json'].map(ext => base+ext), ...['index.ts','index.tsx','index.js'].map(name => path.join(candidate,name))]) {
        if (existsSync(file) && statSync(file).isFile()) return file;
    }
    throw new Error(`Unresolved local frontend dependency: ${path.relative(root,from)} -> ${name}`);
}
export function guestInventory() {
    const seen = new Set();
    const used = new Set();
    function visit(file) {
        if (seen.has(file)) return;
        seen.add(file);
        const source = readFileSync(file,'utf8');
        for (const token of classTokens(source)) used.add(token);
        if (!/\.[jt]sx?$/.test(file)) return;
        const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
        function inspect(node) {
            if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
                const clause = node.importClause;
                const onlyTypes = node.isTypeOnly || clause?.isTypeOnly || (clause && !clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings) && clause.namedBindings.elements.every(item => item.isTypeOnly));
                if (!onlyTypes && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
                    const dependency = resolveLocal(file, node.moduleSpecifier.text);
                    if (dependency && /\.[jt]sx?$|\.json$/.test(dependency)) visit(dependency);
                }
            }
            if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0])) {
                const name = node.arguments[0].text;
                // The resolver preloads this only for a member, never the guest homepage.
                if (!(file.endsWith('/memberPublicLayoutLoader.ts') && ['./MemberDashboardLayout', '@/components/pm/SiteHeader'].includes(name))) {
                    const dependency = resolveLocal(file, name);
                    if (dependency && /\.[jt]sx?$|\.json$/.test(dependency)) visit(dependency);
                }
            }
            ts.forEachChild(node, inspect);
        }
        inspect(ast);
    }
    for (const name of guestRoots) visit(path.join(root,name));
    const all = new Set();
    for (const file of [...sourceFiles(jsRoot), ...sourceFiles(path.join(root,'resources/views'))]) {
        for (const token of classTokens(readFileSync(file,'utf8'))) all.add(token);
    }
    // Skeleton shapes and runtime suffixes are intentionally not statically enumerated.
    const prefixes = [...used].filter(token => token.endsWith('-'));
    prefixes.push('pm-sk-');
    return { used, all, prefixes, files: [...seen].map(file=>path.relative(root,file)).sort() };
}

// Only positive, required class selectors can prove that a rule cannot match the guest tree.
// Keep escaped/unknown selectors, attribute selectors, negative predicates and unknown runtime classes.
// :is/:where are removable only when EVERY alternative requires a non-guest class.
export function requiresExcludedClass(selector, excluded) {
    if (selector.includes('\\')) return false;
    let quote = '', square = 0;
    for (let i=0; i<selector.length; i++) {
        const ch = selector[i];
        if (quote) { if (ch === quote) quote=''; continue; }
        if (ch === '"' || ch === "'") { quote=ch; continue; }
        if (ch === '[') { square++; continue; }
        if (ch === ']') { square--; continue; }
        if (square) continue;
        if (ch === '(') {
            const prefix=selector.slice(0,i).match(/:([\w-]+)$/)?.[1];
            let depth=1, end=i+1, innerQuote='';
            for (;end<selector.length;end++) {
                const c=selector[end];
                if (innerQuote) { if(c===innerQuote) innerQuote=''; continue; }
                if(c==='"'||c==="'"){innerQuote=c;continue;}
                if(c==='(') depth++;
                if(c===')' && --depth===0) break;
            }
            if(depth!==0) return false;
            if ((prefix==='is'||prefix==='where') && postcss.list.comma(selector.slice(i+1,end)).every(part=>requiresExcludedClass(part,excluded))) return true;
            i=end; continue;
        }
        if (ch === '.') {
            const name=selector.slice(i+1).match(/^pm-[a-zA-Z0-9_-]+/)?.[0];
            if(name && excluded(name)) return true;
        }
    }
    return false;
}
export function projectGuestCss(css, inventory) {
    const ast=postcss.parse(css);
    const excluded=name => inventory.all.has(name) && !inventory.used.has(name) && !inventory.prefixes.some(prefix=>name.startsWith(prefix));
    let removedRules=0, removedSelectors=0;
    ast.walkRules(rule => {
        // Preserve keyframe selectors and CSS nesting conservatively.
        for(let ancestor=rule.parent;ancestor;ancestor=ancestor.parent) {
            if(ancestor.type==='rule'||(ancestor.type==='atrule'&&/keyframes$/i.test(ancestor.name))) return;
        }
        const selectors=postcss.list.comma(rule.selector);
        const retained=selectors.filter(selector=>!requiresExcludedClass(selector,excluded));
        if(retained.length===selectors.length) return;
        removedSelectors+=selectors.length-retained.length;
        if(!retained.length) { rule.remove(); removedRules++; }
        else rule.selector=retained.join(',');
    });
    // Preserve cascade layers (including empty layers, which establish ordering).
    const empty=[];
    ast.walkAtRules(rule=>{if(['media','supports','container'].includes(rule.name)&&rule.nodes?.length===0) empty.push(rule);});
    for(const rule of empty) rule.remove();
    return { css:ast.toString(), removedRules, removedSelectors };
}
export function emitGuestCss(buildDir=path.join(root,'public/build')) {
    const manifestPath=path.join(buildDir,'manifest.json');
    const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
    const entry=manifest['resources/css/app.css'];
    if(!entry?.file) throw new Error('Full stylesheet missing from Vite manifest.');
    const full=readFileSync(path.join(buildDir,entry.file),'utf8');
    const inventory=guestInventory();
    const result=projectGuestCss(full,inventory);
    const hash=createHash('sha256').update(result.css).digest('hex').slice(0,16);
    const asset=`assets/homepage-${hash}.css`;
    writeFileSync(path.join(buildDir,asset),result.css);
    // Keep the same Vite manifest contract used by Laravel @vite / Vite::asset.
    manifest['resources/css/homepage.css']={file:asset,name:'homepage',src:'resources/css/homepage.css',isEntry:true};
    writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
    const report={fullBytes:Buffer.byteLength(full),guestBytes:Buffer.byteLength(result.css),removedRules:result.removedRules,removedSelectors:result.removedSelectors,guestSourceFiles:inventory.files.length,guestClasses:inventory.used.size};
    console.log('PHASE4_CSS '+JSON.stringify(report));
    return report;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) emitGuestCss(process.argv[2]);
