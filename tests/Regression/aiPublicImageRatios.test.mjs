import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const formats = JSON.parse(read('resources/js/data/ai-public-image-ratios.json'));
const editor = read('resources/js/pages/admin/PublicPageEditor.tsx');
const uploader = read('resources/js/components/admin/HomepageFields.tsx');
const uploadRequest = read('app/Http/Requests/Admin/UploadHomepageImageRequest.php');
const controller = read('app/Http/Controllers/Admin/PublicPageController.php');
const service = read('app/Support/Admin/AiPublicImage.php');
for (const [slot, file, selector] of [
    ['explore-hero', 'pm-explore-ai.css', '.pm-explore-hero-picture'],
    ['explore-feature', 'pm-explore-ai.css', '.pm-explore-feature-media'],
    ['resume-experience', 'pm-ai-resume-public.css', '.pm-public-resume-feature > .pm-public-resume-photo'],
    ['resume-step', 'pm-ai-resume-public.css', '.pm-public-resume-step .pm-public-resume-photo'],
]) {
    test(`${slot}: exact recommended proportions match all responsive CSS rules`, () => {
        const {width,height,ratioWidth,ratioHeight} = formats[slot];
        assert.equal(width * ratioHeight, height * ratioWidth);
        assert.ok(editor.includes(`'${slot}'`));
        assert.ok(service.includes(`'${slot}'`));
        const ratios = [...read(`resources/css/${file}`).matchAll(/([^{}]+)\{([^{}]+)\}/g)].filter(m=>m[1].trim()===selector).flatMap(m=>[...m[2].matchAll(/aspect-ratio:\s*([\d.]+)\s*\/\s*([\d.]+)/g)]);
        assert.equal(ratios.length,1);
        assert.deepEqual(ratios[0].slice(1).map(Number),[ratioWidth,ratioHeight]);
    });
}
test('shared uploader applies rules only to specified slots and displays dimensions and validation errors', () => {
    assert.match(uploader, /if \(imageSlot\) body.append\('image_slot', imageSlot\)/);
    assert.match(uploader, /imageSlot=\{field.imageSlot\}/);
    assert.match(uploader, /Required aspect ratio/);
    assert.match(uploader, /naturalWidth/);
    assert.match(uploader, /result\?\.errors\?\.image/);
    assert.match(uploadRequest, /'image_slot' => \['sometimes'/);
    assert.match(uploadRequest, /AiPublicImage::matches/);
});
test('save validates changed images inside the existing revision transaction without a new query', () => {
    assert.match(controller, /AiPublicImage::validateSection\(\$page, \$section, \$data\['content'\], PublicPageContent::resolve\(\$page, \$content\)\[\$section\]\)/);
    assert.match(service, /in_array\(\$url, \$before, true\)/);
    assert.match(service, /readStream/);
    assert.doesNotMatch(service, /DB::|::query\(/);
});
