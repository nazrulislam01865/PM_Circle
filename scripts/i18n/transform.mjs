/**
 * Finds the fixed text of a React file and wraps it in tr() / trx() / trd() from resources/js/lib/i18n.ts.
 * Vite runs it while building; extract.mjs runs the same code to list the text. Source files stay as written.
 *
 * Text is translated only where it is shown. Values that are compared, stored or sent to the server are left
 * in English, so logic and forms work the same in every language.
 */
import { transformSync, types as t } from '@babel/core';

const SHOWN = /^(?:title|label|text|placeholder|alt|description|subtitle|heading|eyebrow|summary|message|hint|note|caption|copy|help|helper|badge|cta|detail|body|intro|question|answer|aria-label|aria-description|aria-placeholder|aria-valuetext|aria-roledescription)$|(?:Label|Title|Text|Message|Description|Heading|Placeholder|Hint|Note|Copy|Caption|Subtitle|Eyebrow|Alt)$/;
/** Object fields that hold settings, never text. */
const NOT_SHOWN = /^(?:id|key|slug|type|kind|icon|photo|href|url|src|image|color|colour|tone|layout|variant|status|code|email|phone|date|value|name|format|theme|className|class|style|method|path|to|from|section|page|component|rel|target|d|viewBox|locale|timeZone|event|action)$|(?:Url|Href|Image|Icon|Id|Key|Slug|Color|Path|Class|ClassName|Page|Code)$/;
const SKIPPED_ELEMENTS = new Set(['style', 'script', 'code', 'pre', 'textarea', 'svg']);
const ENGLISH_DATES = /^en(?:-GB|-US)?$/;
const CALLS = /^(?:toast(?:\.\w+)?|(?:window\.)?(?:confirm|alert|prompt))$/;

export const normalize = (text) => text.replace(/\s+/gu, ' ').trim();
// The product name is never translated, also where the logo writes it in two parts.
const hasWords = (text) => /\p{L}{2}/u.test(text.replace(/\{\d+\}/g, '').replace(/^\s*(?:PM|waypoint|PMwaypoint)\s*$/i, ''));
const isSentence = (text) => /^[\p{Lu}“"‘'(]/u.test(text) && /\p{Ll}{2,}/u.test(text) && /\s/.test(text.trim());
/** JSX joins text over several lines with single spaces. */
function jsxText(value) {
    const lines = value.split(/\r\n|\n|\r/);
    let last = 0;
    lines.forEach((line, i) => { if (/[^ \t]/.test(line)) last = i; });
    return lines.reduce((all, line, i) => {
        let part = line.replace(/\t/g, ' ');
        if (i !== 0) part = part.replace(/^ +/, '');
        if (i !== lines.length - 1) part = part.replace(/ +$/, '');
        return part ? all + part + (i !== last ? ' ' : '') : all;
    }, '');
}
const elementName = (node) => (node.type === 'JSXIdentifier' ? node.name : node.type === 'JSXMemberExpression' ? node.property.name : '');
const calleeName = (node) => (t.isIdentifier(node) ? node.name : t.isMemberExpression(node) && !node.computed && t.isIdentifier(node.object) ? `${node.object.name}.${node.property.name}` : '');
const literalAttribute = (opening, name) => opening.attributes.find((item) => t.isJSXAttribute(item) && item.name.name === name);
const containsJsx = (node) => {
    let found = false;
    t.traverseFast(node, (child) => { if (t.isJSXElement(child) || t.isJSXFragment(child)) found = true; });
    return found;
};

export function i18nPlugin({ collect, module = '@/lib/i18n' } = {}) {
    return {
        name: 'pmwaypoint-i18n',
        visitor: {
            // Finish on Program entry, before the React compiler reads the file.
            Program(program) {
                const used = new Set();
                const done = new WeakSet();
                const call = (name, args) => {
                    used.add(name);
                    const node = t.callExpression(t.identifier(`_pm_${name}`), args);
                    done.add(node);
                    return node;
                };
                const note = (text, where) => { const key = normalize(text); if (hasWords(key) && !/\d(?:px|rem)\b|^\(prefers-/.test(key)) collect?.(key, where); };

                /** `Hello ${name}` becomes ["Hello {0}", name]. */
                function template(node, where) {
                    const text = node.quasis.map((part, i) => part.value.cooked + (i < node.expressions.length ? `{${i}}` : '')).join('');
                    if (!hasWords(text)) return node;
                    note(text, where);
                    return call('tr', [t.stringLiteral(text), t.arrayExpression(node.expressions.map((item) => shown(item, where)))]);
                }
                /** An expression whose result is shown to the reader. */
                function shown(node, where) {
                    if (done.has(node)) return node;
                    if (t.isStringLiteral(node)) {
                        if (!hasWords(node.value)) return node;
                        note(node.value, where);
                        return call('tr', [t.stringLiteral(node.value)]);
                    }
                    if (t.isTemplateLiteral(node)) return node.expressions.length ? template(node, where) : shown(t.stringLiteral(node.quasis[0].value.cooked), where);
                    if (t.isConditionalExpression(node)) return t.conditionalExpression(node.test, shown(node.consequent, where), shown(node.alternate, where));
                    if (t.isLogicalExpression(node)) return t.logicalExpression(node.operator, node.operator === '&&' ? node.left : shown(node.left, where), shown(node.right, where));
                    if (t.isParenthesizedExpression(node) || t.isTSAsExpression(node) || t.isTSNonNullExpression(node)) return shown(node.expression, where);
                    if (t.isBinaryExpression(node, { operator: '+' })) {
                        const text = (side) => t.isStringLiteral(side) || t.isTemplateLiteral(side) || t.isBinaryExpression(side, { operator: '+' }) || t.isConditionalExpression(side);
                        return text(node.left) || text(node.right) ? t.binaryExpression('+', text(node.left) ? shown(node.left, where) : call('num', [node.left]), text(node.right) ? shown(node.right, where) : call('num', [node.right])) : node;
                    }
                    if (t.isIdentifier(node) ? node.name !== 'undefined' && node.name !== 'children' : t.isMemberExpression(node) || t.isOptionalMemberExpression(node)) return call('trd', [node]);
                    if (t.isCallExpression(node) && !containsJsx(node) && !node.arguments.some((item) => t.isFunction(item))) return call('trd', [node]);
                    return node;
                }

                /** A value that may turn out to be a number. */
                const isValue = (node) => !t.isStringLiteral(node) && !t.isTemplateLiteral(node) && !containsJsx(node);

                function children(path, tag) {
                    const list = path.node.children;
                    const parts = list.map((child) => {
                        if (t.isJSXText(child)) { const text = jsxText(child.value); return { kind: text === '' ? 'none' : 'text', text, child }; }
                        if (t.isJSXExpressionContainer(child)) {
                            const value = child.expression;
                            if (t.isJSXEmptyExpression(value)) return { kind: 'none', child };
                            if (t.isStringLiteral(value)) return { kind: 'text', text: value.value, child };
                            return { kind: containsJsx(value) || t.isIdentifier(value, { name: 'children' }) || t.isFunction(value) ? 'block' : 'value', child };
                        }
                        return { kind: t.isJSXSpreadChild(child) ? 'spread' : 'block', child };
                    });
                    const where = tag || 'text';
                    // Numbers on screen follow the page language too.
                    const counted = (node) => { const inner = shown(node, where); return isValue(node) ? call('num', [inner]) : inner; };
                    const finish = (part) => {
                        if (part.kind === 'text') {
                            if (!hasWords(part.text)) return /\d/.test(part.text) ? t.jsxExpressionContainer(call('num', [t.stringLiteral(part.text)])) : part.child;
                            note(part.text, where);
                            return t.jsxExpressionContainer(call('tr', [t.stringLiteral(part.text)]));
                        }
                        // A choice between text and an icon still has text to translate.
                        const choice = part.kind === 'block' && t.isJSXExpressionContainer(part.child) && (t.isConditionalExpression(part.child.expression) || t.isLogicalExpression(part.child.expression));
                        return part.kind === 'value' || choice ? t.jsxExpressionContainer(counted(part.child.expression)) : part.child;
                    };
                    const live = parts.filter((part) => part.kind !== 'none');
                    const worded = live.flatMap((part, i) => (part.kind === 'text' && hasWords(part.text) ? [i] : []));
                    if (!worded.length || live.length === 1 || live.some((part) => part.kind === 'spread')) return parts.map(finish);
                    // One sentence split by values or inline elements is translated whole, so the word order can change.
                    let start = worded[0];
                    let end = worded.at(-1);
                    while (start > 0 && live[start - 1].kind !== 'block') start--;
                    while (end < live.length - 1 && live[end + 1].kind !== 'block') end++;
                    const sentence = live.slice(start, end + 1);
                    if (sentence.length === 1) return parts.map(finish);
                    const values = [];
                    const text = sentence.map((part) => {
                        if (part.kind === 'text') return part.text;
                        const node = part.child;
                        values.push(t.isJSXExpressionContainer(node) ? (part.kind === 'value' ? counted(node.expression) : node.expression) : node);
                        return `{${values.length - 1}}`;
                    }).join('');
                    note(text, where);
                    const first = parts.indexOf(sentence[0]);
                    const last = parts.indexOf(sentence.at(-1));
                    return [
                        ...parts.slice(0, first).map(finish),
                        t.jsxExpressionContainer(call('trx', [t.stringLiteral(text), t.arrayExpression(values)])),
                        ...parts.slice(last + 1).map(finish),
                    ];
                }

                program.traverse({
                    // Code marked "i18n-skip" holds content that stays in English, such as the résumé document or a sample question.
                    'FunctionDeclaration|VariableDeclaration'(path) {
                        const comments = [...(path.node.leadingComments ?? []), ...(path.parentPath.isExportNamedDeclaration() ? (path.parentPath.node.leadingComments ?? []) : [])];
                        if (comments.some((comment) => comment.value.includes('i18n-skip'))) path.skip();
                    },
                    JSXElement: {
                        enter(path) {
                            const { openingElement: opening } = path.node;
                            const name = elementName(opening.name);
                            if (SKIPPED_ELEMENTS.has(name) || literalAttribute(opening, 'translate')?.value?.value === 'no') { path.skip(); return; }
                            // An option without a value submits its text, so keep the English one as its value.
                            if (name === 'option' && !literalAttribute(opening, 'value')) {
                                const only = path.node.children.filter((child) => !t.isJSXText(child) || jsxText(child.value) !== '');
                                if (only.length === 1) opening.attributes.push(t.jsxAttribute(t.jsxIdentifier('value'), t.isJSXText(only[0]) ? t.stringLiteral(jsxText(only[0].value)) : t.jsxExpressionContainer(t.cloneNode(only[0].expression))));
                            }
                        },
                        exit(path) { path.node.children = children(path, elementName(path.node.openingElement.name)); },
                    },
                    JSXFragment: { exit(path) { path.node.children = children(path, ''); } },
                    JSXAttribute: {
                        exit(path) {
                            const name = path.node.name.name;
                            if (typeof name !== 'string' || !SHOWN.test(name)) return;
                            const value = path.node.value;
                            const next = t.isStringLiteral(value) ? shown(t.stringLiteral(normalize(value.value)), name) : t.isJSXExpressionContainer(value) && !containsJsx(value) ? shown(value.expression, name) : null;
                            if (next && done.has(next) || next && t.isJSXExpressionContainer(value)) path.node.value = t.jsxExpressionContainer(next);
                        },
                    },
                    // Month and day names follow the page language. Machine formats such as en-CA are left alone.
                    'CallExpression|NewExpression': {
                        exit(path) {
                            const { callee, arguments: args } = path.node;
                            const shows = t.isMemberExpression(callee) && !callee.computed && (/^toLocale(?:Date|Time)String$/.test(callee.property.name) || callee.property.name === 'DateTimeFormat');
                            if (shows && (!args.length || t.isIdentifier(args[0], { name: 'undefined' }) || t.isStringLiteral(args[0]) && ENGLISH_DATES.test(args[0].value))) {
                                args[0] = call('dateLocale', args.length ? [args[0]] : []);
                                return;
                            }
                            if (!t.isCallExpression(path.node)) return;
                            if (done.has(path.node) || !CALLS.test(calleeName(path.node.callee)) || !path.node.arguments.length) return;
                            path.node.arguments[0] = shown(path.node.arguments[0], 'message');
                        },
                    },
                    // Listed for translation only. They are translated where they are shown.
                    StringLiteral(path) {
                        const { parent, node } = path;
                        if (!collect || done.has(parent) || t.isJSXAttribute(parent) || t.isBinaryExpression(parent) && parent.operator !== '+' || t.isImportDeclaration(parent) || t.isSwitchCase(parent) || t.isTSLiteralType(parent)) return;
                        const text = normalize(node.value);
                        if (t.isCallExpression(parent) && t.isIdentifier(parent.callee, { name: 'tr' })) { note(text, 'tr'); return; }
                        if (t.isObjectProperty(parent)) {
                            if (parent.value !== node) return;
                            const key = parent.key.name ?? parent.key.value ?? '';
                            if (NOT_SHOWN.test(key) ? key === 'name' && isSentence(text) : SHOWN.test(key) ? /^[\p{Lu}\d“"‘'(]/u.test(text) : isSentence(text)) note(text, key);
                            return;
                        }
                        if (t.isArrayExpression(parent) ? /^\p{Lu}/u.test(text) && /\p{Ll}/u.test(text) : isSentence(text)) note(text, 'text');
                    },
                    // Text built outside JSX, such as an error message with a number in it, is translated where it is written.
                    TemplateLiteral: {
                        exit(path) {
                            if (!path.node.expressions.length || path.parentPath.isTaggedTemplateExpression() || path.findParent((parent) => parent.isJSXAttribute() || parent.isFunction())?.isJSXAttribute() || path.parentPath.isBinaryExpression()) return;
                            const text = path.node.quasis.map((part, i) => part.value.cooked + (i < path.node.expressions.length ? `{${i}}` : '')).join('');
                            if (!/\p{Ll}{2,}[^{}]* |^\{\d+\} \p{Ll}{3,}/u.test(text) || /[/=<>;#]|: ?\{\d+\}(?:px|rem|%)/.test(text) || !(isSentence(text) || /^\{\d+\} \p{Ll}/u.test(text))) return;
                            path.replaceWith(template(path.node, 'message'));
                            path.skip();
                        },
                    },
                });
                if (used.size) {
                    program.unshiftContainer('body', t.importDeclaration([...used].map((name) => t.importSpecifier(t.identifier(`_pm_${name}`), t.identifier(name))), t.stringLiteral(module)));
                }
            },
        },
    };
}

export function transform(code, filename, options) {
    return transformSync(code, {
        filename, babelrc: false, configFile: false, sourceMaps: true, retainLines: true, compact: false,
        parserOpts: { plugins: [...(filename.endsWith('.tsx') ? ['jsx'] : []), 'typescript'] },
        plugins: [i18nPlugin(options)],
    });
}
