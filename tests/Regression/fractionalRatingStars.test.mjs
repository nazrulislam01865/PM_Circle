import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const code = ts.transpileModule(read('resources/js/components/learning/RatingStars.tsx'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    reportDiagnostics: true,
});
assert.equal(code.diagnostics.length, 0);
// Inspect the actual component's element tree with a small JSX runtime stub.
const jsx = (type, props) => ({ type, props });
const exports = {};
vm.runInNewContext(code.outputText, { exports, require: name => {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === 'lucide-react') return { Star: 'Star' };
    throw new Error(`Unexpected import: ${name}`);
}});
function display(rating) {
    const node = exports.RatingStars({ rating, showValue: true });
    const [stars, numeric] = node.props.children;
    const single = stars.props.children;
    const overlay = single.props.children[1];
    const fill = overlay ? 100 - Number(overlay.props.style.clipPath.match(/inset\(0 ([\d.]+)%/)[1]) : 0;
    return { fill: Number(fill.toFixed(6)), value: numeric.props.children, label: node.props['aria-label'] };
}
for (const [rating, fill] of [[4.5,90], [4,80], [3.75,75], [3.3,66], [5,100], [3,60], [2.75,55], [1.01,20.2]]) {
    test(`${rating}: one proportional star and numeric value`, () => {
        assert.deepEqual(display(rating), { fill, value: rating, label: `${rating} out of 5 stars` });
    });
}
test('unrated and invalid values never appear as a real rating', () => {
    for (const rating of [null, 0, NaN, Infinity, -1]) {
        assert.deepEqual(display(rating), { fill: 0, value: 'Not rated yet', label: 'Not rated yet' });
    }
});
test('aggregates retain two decimals and every average surface uses the shared renderer', () => {
    assert.match(read('app/Models/LearningCourse.php'), /round\(\(float\) \$attributes\['public_rating'\], 2\)/);
    assert.match(read('app/Domain/Learning/Queries/DemoCourseCatalog.php'), /withAvg\('reviews as public_rating', 'rating'\)/);
    const details = read('resources/js/components/learning/CourseDetail.tsx');
    assert.match(details, /<RatingStars rating=\{rating\} showValue/);
    assert.match(details, /<RatingStars rating=\{course.rating\} showValue/);
    assert.match(read('resources/js/components/learning/PublicCourseCatalog.tsx'), /<RatingStars rating=\{course.rating\} showValue/);
    assert.doesNotMatch(read('resources/js/components/learning/LessonCommunityPanels.tsx'), /<RatingStars/);
});
