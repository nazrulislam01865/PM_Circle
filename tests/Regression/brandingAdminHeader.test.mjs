import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
test('branding uses the existing local picker with separate upload limits and reset state', () => {
    const page = read('resources/js/pages/admin/SiteBranding.tsx');
    const picker = read('resources/js/components/pm/ImageUploadField.tsx');
    assert.equal((page.match(/<ImageUploadField/g) ?? []).length, 4);
    assert.match(page, /authArtworkSlots\.map/);
    assert.doesNotMatch(page, /type="file"/);
    assert.match(page, /maxBytes=\{5 \* 1024 \* 1024\}/);
    assert.match(page, /acceptedTypes=\{\['image\/png', 'image\/svg\+xml'\]\} maxBytes=\{512 \* 1024\}/);
    assert.match(page, /reset_logo: reset/);
    assert.match(page, /reset_favicon: reset/);
    assert.match(page, /reset_footer_logo: reset/);
    assert.match(picker, /removeExisting \? fallbackUrl : existingUrl/);
    assert.match(picker, /!acceptedTypes.includes\(next.type\) \|\| next.size > maxBytes/);
    assert.match(picker, /URL.revokeObjectURL/);
    assert.match(picker, /onDrop=/);
    assert.match(page, /forceFormData: true/);
});
test('admin and member share the compact header but retain role-specific controls', () => {
    const admin = read('resources/js/layouts/admin/AdminLayout.tsx');
    const member = read('resources/js/components/dashboard/MemberCompactHeader.tsx');
    assert.match(admin, /<CompactWorkspaceHeader label="Administrator header"/);
    assert.match(member, /<CompactWorkspaceHeader label="Member header"/);
    assert.match(admin, /aria-label="Search admin pages"/);
    assert.match(admin, /href="\/admin\/post-reports" className="pm-admin-overview-header-button"/);
    assert.match(admin, /href="\/admin\/logout" method="post"/);
    assert.doesNotMatch(admin, /<NotificationBell|<DashboardHeader/);
    assert.match(admin, /aria-controls="pm-admin-navigation" aria-expanded=\{mobileOpen\}/);
    assert.match(admin, /\{topbarAction\}/);
});
test('admin sign-in shares the public header in logo-only mode and preserves the admin endpoint', () => {
    const admin = read('resources/js/pages/auth/admin-login.tsx');
    const member = read('resources/js/layouts/pm/AuthPageFrame.tsx');
    assert.match(admin, /<HomeHeader brandOnly \/>/);
    assert.match(member, /isGuest \? <HomeHeader \/>/);
    assert.match(admin, /form.post\('\/admin\/login'/);
});

test('logo-only header excludes navigation, utilities and search from the rendered branch', () => {
    const header = read('resources/js/components/home/v2/HomeHeader.tsx');
    assert.match(header, /brandOnly = false/);
    assert.match(header, /const pageUsesPrototypeWordmark = !brandOnly/);
    assert.match(header, /<Brand \/>\s*\{pageUsesPrototypeWordmark && [\s\S]*?\{!brandOnly && <>[\s\S]*?<nav[^>]*className=[\s\S]*?pm-v2-header-utilities[\s\S]*?<\/>\}/);
    assert.match(header, /\{!brandOnly && searchOpen && <HomeSearch onClose=\{close\} unifiedSearchHref=\{unifiedSearchHref\}\/>\}/);
});
test('uploaded artwork has no added background in any theme or footer', () => {
    const css = read('resources/css/pm-branding.css');
    assert.match(css, /\.pm-brand img\.pm-brand-image \{ background: none; border-radius: 0;/);
    assert.doesNotMatch(css, /\.pm-unified-footer-dark|\.pm-brand-on-dark|\.dark\)/);
    assert.match(css, /\.pm-branding-card \.pm-image-upload-preview \{[^}]*background: transparent; border: 0; border-radius: 0;/);
});
