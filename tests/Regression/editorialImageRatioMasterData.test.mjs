import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editDimensions, ratioFor, sameRatio, sizeForRatio } from '../../resources/js/components/admin/ai/editorialImageDimensions.mjs';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const picker = read('resources/js/components/admin/ai/EditorialImageConnectionPicker.tsx');
const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
const master = read('app/Support/Admin/HomepageMasterData.php');

test('ratio choices are supplied by the existing active, ordered master data query', () => {
    assert.match(master, /EDITORIAL_IMAGE_RATIO = 'editorial_image_ratio'/);
    assert.match(master, /self::EDITORIAL_IMAGE_GROUPS \+ SignupMasterData/);
    assert.match(master, /orderBy\('sort_order'\)->orderBy\('id'\)/);
    assert.match(master, /where\('is_active', true\)/);
    assert.match(controller, /HomepageMasterData::options\(categories: \[\$ratioCategory\]\)/);
    assert.match(controller, /'ratio_presets' => \$ratioPresets/);
    assert.match(picker, /const presets=data\?\.ratio_presets\?\?\[\]/);
    assert.doesNotMatch(picker, /1536x1024|1024x1536|1024x1024/);
});
test('manual dimensions and legacy model validation remain independent of master data visibility', () => {
    assert.match(controller, /'standard_sizes' => EditorialImageConnection::SIZES/);
    assert.match(picker, /standardSizes.includes\(size\)/);
    assert.match(picker, /presetSize\(p.value\)===null/);
    assert.match(picker, /setSize\(next.size\);setRatio\(ratioFor\(next.size,next.ratio_presets\?\?\[\]\)\)/);
    assert.match(picker, /const nextSize=presetSize\(value\)/);
    assert.match(picker, /setSize\(editDimensions\(size,axis,value,ratio\)\)/);
    assert.match(controller, /EditorialImageConnection::sizeError\(\$data\['size'\], \$data\['model'\]\)/);
    assert.match(picker, /No active image presets/);
});
test('administrators can navigate to the master data category directly and preserve the verified save path', () => {
    assert.match(read('resources/js/components/admin/catalog-groups.ts'), /key: 'editorial_image_ratio'/);
    assert.match(picker, /master-data\?category=editorial_image_ratio/);
    assert.match(read('resources/js/pages/admin/MasterData.tsx'), /imageRatios \? '16:9'/);
    assert.match(read('app/Http/Requests/Admin/StoreMasterDataOptionRequest.php'), /EditorialImageRatio::normalize/);
    assert.match(controller, /\$credentials->probe\(EditorialImageConnection::SLOT/);
    assert.match(controller, /abort_unless\(\$code === 'OPERATION_VERIFIED'/);
});


test('the selected master ratio supports multiple resolutions and both editable axes', () => {
    const presets = [{value:'3:2'}, {value:'16:9'}, {value:'1:1'}];
    assert.equal(ratioFor('1920x1280', presets), '3:2');
    assert.equal(ratioFor('2048x1152', presets), '16:9');
    assert.equal(ratioFor('1920x640', presets), 'custom');
    assert.equal(editDimensions('1536x1024', 'width', '1920', '3:2'), '1920x1280');
    assert.equal(editDimensions('1536x1024', 'height', '768', '3:2'), '1152x768');
    assert.equal(editDimensions('1536x864', 'width', '2048', '16:9'), '2048x1152');
    assert.equal(editDimensions('1024x1024', 'height', '1536', '1:1'), '1536x1536');
    assert.equal(editDimensions('1536x864', 'width', '1601', '16:9'), '1601x');
    assert.equal(editDimensions('1536x864', 'width', '', '16:9'), 'x');
    assert.equal(editDimensions('1536x1024', 'height', '512', 'custom'), '1536x512');
    assert.equal(sameRatio('1920x1280','1536x1024'), true);
    assert.equal(sameRatio('1920x1280','1536x864'), false);
    assert.equal(sameRatio('0x0','1536x864'), false);
});
test('the image form removes redundant static explanations while retaining actionable validation', () => {
    for (const text of ['Generation size:', 'Custom dimensions require a successful paid connection test', 'For restricted OpenAI keys', 'Provider-managed image tools may incur additional charges', 'ready for connection testing']) assert.ok(!picker.includes(text));
    assert.match(picker, /dimensionError&&<small/);
    assert.match(picker, /missing_prices/);
    assert.match(picker, /Test & save connection/);
});

test('ratio selection derives compatible pixels locally, without storing resolution presets', () => {
    const standard = ['1536x1024', '1024x1024', '1024x1536'];
    const valid = size => {
        const [w,h] = size.split('x').map(Number);
        return w > 0 && h > 0 && w <= 3840 && h <= 3840 && w % 16 === 0 && h % 16 === 0 && Math.max(w,h) <= 3 * Math.min(w,h) && w*h >= 655360 && w*h <= 8294400;
    };
    assert.equal(sizeForRatio('16:9','1536x1024',standard,true,valid),'1536x864');
    assert.equal(sizeForRatio('9:16','1536x1024',standard,true,valid),'864x1536');
    assert.equal(sizeForRatio('3:2','1920x1280',standard,true,valid),'1920x1280');
    assert.equal(sizeForRatio('3:1','1536x1024',standard,true,valid),'1536x512');
    assert.equal(sizeForRatio('4:1','1536x1024',standard,true,valid),null);
    assert.equal(sizeForRatio('16:9','1536x1024',standard,false,s=>standard.includes(s)),null);
    assert.equal(sizeForRatio('1:1','1536x1024',standard,false,s=>standard.includes(s)),'1024x1024');
    assert.equal(sizeForRatio('100000:100001','1536x1024',standard,true,valid),null);
    const request=read('app/Http/Requests/Admin/StoreMasterDataOptionRequest.php');
    assert.doesNotMatch(request,/EditorialImageConnection::sizeError/);
    assert.doesNotMatch(read('resources/js/pages/admin/MasterData.tsx'),/1536x864|default width x height/);
});
