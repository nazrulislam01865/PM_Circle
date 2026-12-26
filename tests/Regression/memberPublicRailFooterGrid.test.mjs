import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const css = read('resources/css/pm-member-sidebar-restore.css');
const member = read('resources/js/layouts/pm/MemberDashboardLayout.tsx');
const publicLayout = read('resources/js/layouts/pm/PublicLayout.tsx');
const footer = read('resources/js/components/pm/SiteFooter.tsx');
const appCss = read('resources/css/app.css');
const topCss = read('resources/css/pm-member-top-header.css');

test('member footer is one full-width section after the content, with no sidebar column', () => {
    assert.match(member, /<MemberTopHeader dashboard=\{dashboard\}[^\n]*\/>\s*<div className="pm-member-content-frame">/);
    assert.match(member, /<\/main>\s*<\/div>\s*<\/div>\s*<\/div>\s*<SiteFooter member(?: memberLead=\{help\})?\/>\s*<\/div>;/);
    assert.doesNotMatch(member, /<DashboardSidebar/);
    assert.match(css, /\.pm-app\.pm-member-sidebar-layout\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;/s);
    assert.match(topCss, /\.pm-member-top-layout > \.pm-member-content-frame \{ display: block;/);
    assert.match(topCss, /\.pm-member-top-layout > \.pm-member-footer\s*\{[^}]*width:\s*100%;[^}]*padding:\s*var\(--s3\) calc\(\(100% - var\(--pm-member-top-rail\)\) \/ 2\);/s);
    assert.match(topCss, /--pm-member-top-rail: min\(var\(--pmw-content-max, 1280px\), calc\(100% - 2 \* var\(--pm-member-top-gutter\)\)\)/);
});

test('member screens and public-style routes align content within the same responsive rail', () => {
    assert.match(css, /\.pm-app\.pm-member-sidebar-layout:not\(\.pm-member-full-width\) \.pm-dash-body\s*\{[^}]*width:\s*min\(var\(--pm-v2-container-width\),/s);
    assert.match(css, /\.pm-member-sidebar-layout\.pm-member-full-width \.pm-member-public-content > \.pm-container\s*\{[^}]*margin-inline:\s*auto\s*;/s);
    assert.match(read("resources/css/pm-design-tokens.css"), /@media \(max-width: 1050px\)[\s\S]*--pm-v2-prototype-rail:\s*90vw/);
    assert.doesNotMatch(css, /--pm-v2-container-width\s*:/);
    assert.match(publicLayout, /<MemberDashboardLayout dashboard=\{memberShell\}/);
});

test('the approved public/footer components and guest styles are reused without changes', () => {
    assert.match(member, /<MemberTopHeader dashboard=\{dashboard\}/);
    assert.match(member, /<SiteFooter member(?: memberLead=\{help\})?\/>/);
    assert.match(appCss, /@import '\.\/pm-member-top-header\.css';/);
    assert.match(footer, /<HomeFooter content=\{content\}/);
    assert.match(appCss, /@import '\.\/pm-member-sidebar-restore\.css';/);
    assert.match(appCss, /@import '\.\/pm-public-layout-consistency\.css';/);
});
