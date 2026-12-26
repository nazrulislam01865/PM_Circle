import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const layout = read('resources/js/layouts/admin/AdminLayout.tsx');
const css = read('resources/css/pm-admin.css');

test('footer upload and reset use existing revision-checked branding transaction and validation', () => {
    const controller = read('app/Http/Controllers/Admin/SiteBrandingController.php');
    assert.equal((controller.match(/foreach \(SiteBranding::ASSET_FIELDS as \$field\)/g) ?? []).length, 2);
    assert.match(read('app/Support/Admin/SiteBranding.php'), /ASSET_FIELDS = \['logo', 'favicon', 'footer_logo', 'login_artwork', 'signup_artwork'\]/);
    assert.match(controller, /lockForUpdate/);
    const request = read('app/Http/Requests/Admin/UpdateSiteBrandingRequest.php');
    assert.match(request, /'footer_logo' => \['nullable', .*reset_footer_logo.*'image', 'mimes:png,jpg,jpeg,webp', 'max:2048'/);
    assert.match(request, /'reset_footer_logo' => \['sometimes', 'boolean'\]/);
    assert.match(read('app/Support/Admin/SiteBranding.php'), /\$footerLogo = self::url\(\$content\['footer_logo_path'\] \?\? null, ''\)/);
    assert.match(read('app/Support/Admin/SiteBranding.php'), /'footer_logo_url' => \$footerLogo/);
});
test('only footer chooses separate artwork with existing brand fallback and dark preview', () => {
    const footer = read('resources/js/components/pm/FooterIdentity.tsx');
    assert.match(footer, /footerLogo && failedLogo !== footerLogo/);
    assert.match(footer, /onError=\{\(\) => setFailedLogo\(footerLogo\)\}/);
    assert.match(footer, /: <BrandArtwork small=\{compact\} tagline=\{content.brand_tagline\}/);
    assert.match(read('resources/js/components/pm/Brand.tsx'), /const source = iconOnly && branding.custom_favicon \? branding.favicon_url : branding.logo_url/);
    assert.match(read('resources/css/pm-branding.css'), /\.pm-branding-footer-card \.pm-image-upload-preview \{ background: var\(--pm-v2-footer-bg\)/);
});
test('all existing admin destinations remain available in logical sections', () => {
    const nav = layout.slice(layout.indexOf('<nav id="pm-admin-navigation"'), layout.indexOf('</nav>'));
    const sections = [...nav.matchAll(/<h2 className="pm-admin-nav-label[^>]*>(.*?)<\/h2>/g)].map(match => match[1]);
    assert.deepEqual(sections, ['Overview','Learning &amp; exams','Community &amp; rewards','Membership &amp; billing','AI &amp; editorial','Website &amp; navigation','Legal &amp; support','System administration','Quick links']);
    for (const href of ['/admin/learning/courses','/admin/learning/courses/import','/admin/exam-simulator/pmp/questions','/admin/ai/daily-challenge/workspace','/admin/interview-preparation','/admin/post-reports','/admin/events','/admin/reaction-icons','/admin/achievements','/admin/profile-rewards','/admin/membership-validity','/admin/trend-reports','/admin/branding','/admin/homepage','/admin/learning/courses/catalog-settings','/admin/exam-simulator/pmp','/admin/public-pages/about','/admin/public-pages/explore-ai','/admin/public-pages/ai-resume-assistant','/admin/public-pages/trends','/admin/public-pages/compare-plans','/admin/public-pages/refund-policy','/admin/navigation','/admin/legal/terms','/admin/legal/privacy','/admin/support-requests','/admin/master-data','/admin/audit-log','/admin/logout']) assert.ok(nav.includes(href), href);
    assert.match(layout, /aiManagementGroups.map/);
    assert.match(layout, /href="\/admin\/footer"/);
});
test('mobile drawer is off-canvas, touch friendly, and locks background with keyboard dismissal', () => {
    assert.match(layout, /const adminDrawerMedia = '\(max-width: 58rem\)'/);
    assert.match(layout, /role=\{mobileOpen \? 'dialog' : undefined\} aria-modal=\{mobileOpen \|\| undefined\}/);
    assert.match(layout, /inert=\{mobileOpen \|\| undefined\}/);
    assert.match(layout, /document.body.style.overflow = 'hidden'/);
    assert.match(layout, /document.body.style.overflow = previousOverflow/);
    assert.match(layout, /event.key === 'Escape'/);
    assert.match(layout, /event.key === 'Tab'/);
    assert.match(layout, /mobileTriggerRef.current\?\.focus\(\)/);
    assert.match(css, /@media \(max-width: 58rem\)[\s\S]*?\.pm-admin-sidebar \{ display: none; position: fixed;[^}]*height: 100dvh;[^}]*overflow-y: auto/);
    assert.match(css, /\.pm-admin-sidebar :is\(\.pm-admin-nav-link, \.pm-admin-submenu-link\) \{ min-height: var\(--control-touch\)/);
});
