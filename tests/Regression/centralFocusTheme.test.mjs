import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../../'+path, import.meta.url), 'utf8');
const css = name => read('resources/css/'+name+'.css');
const token = (text, name) => text.match(new RegExp(`${name}:\\s*([^;}]+)`))?.[1].trim();
function luminance(hex) {
    return hex.replace('#','').match(/../g).map(x=>parseInt(x,16)/255)
        .map(x=>x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4)
        .reduce((total,x,i)=>total+x*[.2126,.7152,.0722][i],0);
}
const contrast = (a,b) => (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);

test('central Growth focus uses a violet role with high contrast in both themes, without redefining the mint accent',()=>{
    const palette=css('pmw'), theme=css('pm-frontend-brand');
    const violet=token(palette,'--pmw-primary'), dark=theme.split(':root.dark[data-pm-brand="growth"]')[1];
    const lavender=token(dark,'--pm-guide-blue');
    assert.equal(token(palette,'--pmw-focus'),'var(--pmw-primary)');
    assert.equal(token(theme,'--pm-guide-focus'),'var(--pmw-focus)');
    assert.equal(token(dark,'--pmw-focus'),'var(--pm-guide-blue)');
    assert.equal(token(palette,'--pmw-accent'),'#40dcc0');
    assert.ok(contrast(violet,'#ffffff')>=3);
    assert.ok(contrast(violet,'#f8f7fc')>=3);
    assert.ok(contrast(lavender,'#191624')>=3);
    assert.ok(contrast(lavender,'#211d35')>=3);
});
test('previous mint outlines consume central focus; existing violet and admin focus stay independent',()=>{
    for (const file of ['pm-growth-prototype','pm-prototype-guest-menu','pm-growth-policy-nav']) {
        const declarations=css(file);
        assert.match(declarations, /:focus-visible[^{}]*\{[^{}]*outline:\s*[^{};]+var\(--pmw-focus\)/,file);
        assert.doesNotMatch(declarations, /:focus-visible[^{}]*\{[^{}]*outline:\s*[^{};]+var\(--pmw-accent/,file);
    }
    assert.match(css('pmwaypoint'),/\.pm-app :focus-visible\s*\{[^{}]*outline:\s*2px solid var\(--pm-tone-5299ed\)/);
    // Shared semantic focus still resolves to the admin blue outside the Growth marker.
    assert.equal(token(css('pm-design-tokens'),'--pm-guide-focus'),'var(--pm-guide-blue)');
    assert.equal(token(css('pm-design-tokens'),'--pm-acs-focus'),'var(--pm-acs-violet)');
    assert.equal(token(css('pm-design-tokens'),'--pm-acs-tag-green-bg'),'#d8f8ef');
});
test('standalone launch uses high-contrast violet while preserving its genuine mint hover and accent',()=>{
    const launch=read('resources/views/launch/index.blade.php');
    assert.match(launch,/a:focus-visible\{outline:3px solid var\(--focus\);outline-offset:5px\}/);
    assert.ok(contrast(token(launch,'--focus'),token(launch,'--ink'))>=3);
    assert.equal(token(launch,'--mint'),'#40DCC0');
    assert.match(launch,/\.social:hover\{color:var\(--mint\);border-color:var\(--mint\)/);
});
