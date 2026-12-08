import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
test('global brand is shared by public, member, admin, footer and certificate', () => {
    const brand = read('resources/js/components/pm/Brand.tsx');
    assert.match(brand, /branding\.logo_url/);
    assert.match(read('resources/js/pages/auth/admin-login.tsx'), /<HomeHeader brandOnly \/>/);
    assert.match(brand, /usePage<\{ branding/);
    for (const p of ['resources/js/components/home/v2/HomeHeader.tsx','resources/js/components/dashboard/DashboardSidebar.tsx','resources/js/components/dashboard/MemberHomeHeader.tsx','resources/js/layouts/admin/AdminLayout.tsx','resources/js/layouts/auth/auth-simple-layout.tsx']) assert.match(read(p), /<Brand/);
    for (const p of ['resources/js/components/pm/FooterIdentity.tsx','resources/js/components/app-logo.tsx','resources/js/pages/learning/CertificateShow.tsx']) assert.match(read(p), /<BrandArtwork/);
    assert.match(read('resources/js/components/app-logo-icon.tsx'), /branding\.logo_url/);
});
test('dynamic favicon and uploaded asset URL are shared and cache invalidation exists', () => {
    assert.match(read('resources/views/app.blade.php'), /site-favicon.*favicon_url/);
    assert.match(read('resources/views/app.blade.php'), /site-apple-icon.*apple_icon_url/);
    assert.match(read('resources/js/components/pm/Brand.tsx'), /getElementById\('site-favicon'\)/);
    assert.match(read('app/Http/Middleware/HandleInertiaRequests.php'), /SiteBranding::load/);
    assert.match(read('app/Support/Admin/SiteBranding.php'), /PublicHomepageCache::configuration/);
    assert.match(read('app/Support/Home/PublicHomepageCache.php'), /Cache::remember\(\$name, \$ttl, \$loader\)/);
    assert.match(read('app/Http/Controllers/Admin/SiteBrandingController.php'), /SiteBranding::clearCache/);
    for(const p of ['public/images/branding/pmwaypoint.png','public/favicon.svg','public/favicon.ico','public/apple-touch-icon.png']) assert.ok(existsSync(new URL(`../../${p}`, import.meta.url)), p);
});
test('uploads are admin-only, checked and saved transactionally', () => {
    assert.match(read('routes/web.php'), /middleware\(\['auth', 'pm\.admin', 'verified'\]\)->prefix\('admin'\)/);
    assert.match(read('routes/web.php'), /Route::post\('\/branding'.*throttle:10,1/);
    const request = read('app/Http/Requests/Admin/UpdateSiteBrandingRequest.php');
    assert.match(request, /is_admin === true/);
    assert.match(request, /mimes:png,jpg,jpeg,webp/);
    assert.match(request, /ratio=1\/1/);
    const controller = read('app/Http/Controllers/Admin/SiteBrandingController.php');
    assert.match(controller, /lockForUpdate/);
    assert.match(controller, /DB::transaction/);
    assert.match(controller, /Storage::disk\('public'\)->delete/);
});
test('legacy footer editor delegates branding, product names are fixed and historical versions preserved', () => {
    assert.match(read('resources/js/pages/admin/SiteFooterEditor.tsx'), /href="\/admin\/branding"/);
    assert.doesNotMatch(read('resources/js/pages/admin/SiteFooterEditor.tsx'), /value=\{data\.brand_logo/);
    assert.match(read('config/app.php'), /'name' => 'PMwaypoint'/);
    assert.match(read('resources/js/app.tsx'), /const appName = 'PMwaypoint'/);
    const migration = read('database/migrations/2026_11_30_000101_rebrand_platform_content.php');
    assert.match(migration, /legal_page_versions'\)->insertGetId/);
    assert.match(migration, /ai_prompt_versions'\)->insert/);
    assert.doesNotMatch(migration, /DB::table\('(users|posts|comments|subscriptions)'\)/);
});

test('branding is a standalone sidebar link immediately after Overview, independent of submenu state', () => {
    const layout = read('resources/js/layouts/admin/AdminLayout.tsx');
    const nav = layout.slice(layout.indexOf('<nav id="pm-admin-navigation"'), layout.indexOf('</nav>'));
    assert.match(nav, /<span>Overview<\/span>\s*<\/Link>\s*<Link href="\/admin\/branding" aria-current=\{isBranding/);
    assert.match(nav, /pm-admin-nav-link \$\{isBranding \? 'is-active' : ''\}/);
    assert.equal((layout.match(/<Link href="\/admin\/branding"/g) ?? []).length, 1);
    assert.match(layout, /const isNavigation = active === '\/admin\/navigation' \|\| active === '\/admin\/footer' \|\| active === '\/admin\/page-visibility';/);
    assert.match(layout, /title: 'Site branding', href: '\/admin\/branding'/);
    assert.match(read('routes/web.php'), /Route::get\('\/branding'.*SiteBrandingController::class, 'edit'/);
});

test('custom artwork is standalone even if an old record was saved in symbol mode', () => {
    const brand = read('resources/js/components/pm/Brand.tsx');
    const service = read('app/Support/Admin/SiteBranding.php');
    assert.match(brand, /const custom = branding\.custom_logo && !usingFallback/);
    assert.match(brand, /!custom && !iconOnly && <span className="pm-brand-copy"/);
    assert.match(brand, /pm-brand-image pm-brand-wordmark/);
    assert.match(service, /'logo_mode' => ! empty\(\$content\['logo_path'\]\) \? 'wordmark' : 'symbol'/);
    assert.doesNotMatch(read('resources/js/pages/admin/SiteBranding.tsx'), /branding-mode|Logo format/);
    assert.match(read('resources/js/pages/admin/SiteBranding.tsx'), /existingUrl=\{identity.logo_url\}/);
});
test('logo has independent responsive wordmark sizing and sidebar controls cannot shrink', () => {
    const css = read('resources/css/pm-branding.css');
    assert.match(css, /max-width: min\(100%, 12rem\)/);
    assert.match(css, /\.pm-dash-side-logo :is\(\.pm-dash-sidebar-close, \.pm-dash-drawer-close\) \{ flex: 0 0 auto/);
    assert.doesNotMatch(css, /\.pm-unified-footer-dark|\.pm-brand-on-dark/);
    assert.match(read('resources/js/components/dashboard/DashboardSidebar.tsx'), /iconOnly=\{compact\}/);
    const imports = read('resources/css/app.css');
    assert.ok(imports.lastIndexOf('pm-branding.css') > imports.lastIndexOf('pm-member-sidebar-restore.css'));
});
test('migration selects every course field it reads from the real schema', () => {
    const migration = read('database/migrations/2026_11_30_000101_rebrand_platform_content.php');
    assert.match(migration, /\$jsonFields = \['presentation', 'objectives', 'outline', 'lessons'\]/);
    assert.match(migration, /select\(\['id', \.\.\.\$textFields, \.\.\.\$jsonFields\]\)/);
    assert.match(migration, /foreach \(\$jsonFields as \$field\)/);
});
test('email headers do not repeat the wordmark', () => {
    assert.match(read('resources/views/mail/brand-logo.blade.php'), /@if \(! \$identity\['custom_logo'\]\)/);
    for (const file of ['signup-verification-code', 'password-reset-link']) {
        assert.match(read(`resources/views/mail/${file}.blade.php`), /@include\('mail.brand-logo'\)\s*<\/td>/);
    }
});
