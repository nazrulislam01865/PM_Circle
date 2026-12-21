import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shouldShowMemberFooter, shouldShowSiteFooter } from '../../resources/js/components/pm/siteFooterVisibility.ts';
import { memberBreadcrumbs } from '../../resources/js/components/dashboard/memberBreadcrumbs.ts';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('purchase guide delegates all chrome to the shared public and member shells', () => {
    const page = read('resources/js/pages/public/HowToPurchase.tsx');
    const css = read('resources/css/pm-how-to-purchase.css');
    const launch = read('resources/js/components/billing/LaunchPanels.tsx');
    const shell = read('resources/js/layouts/pm/GrowthLayout.tsx');
    assert.match(page, /<LaunchPage policy title=\{title\} subtitle=\{subtitle\}>/);
    assert.match(launch, /<GrowthLayout mainClassName=/);
    assert.match(shell, /<HomeHeader/);
    assert.match(shell, /<SiteFooter/);
    assert.match(page, /<PolicyNavigation current="payment-help"/);
    assert.match(page, /<PolicyDocumentBody>/);
    assert.match(page, /role="tablist"/);
    assert.match(page, /role="tabpanel"/);
    assert.match(page, /onKeyDown=\{handleTabKey\}/);
    assert.match(page, /<PurchaseSteps steps=/);
    assert.doesNotMatch(page, /<(header|footer|main)\b|<Brand\b/);
    assert.doesNotMatch(css, /pm-purchase-(header|footer|hero-grid)|pm-brand|66\.667vw/);
    assert.match(page, /pm-guide-button is-outline/);
    assert.match(css, /@container member-workspace/);
    assert.equal(shouldShowSiteFooter('/how-to-purchase'), true);
    assert.equal(shouldShowMemberFooter('/how-to-purchase'), true);
    assert.deepEqual(memberBreadcrumbs('/how-to-purchase', {}, { title: 'How to Purchase' }), [
        { label: 'Home', href: '/dashboard' }, { label: 'How to Purchase' },
    ]);
});

test('split banner is opt-in and retains ordinary shared banner behavior', () => {
    const banner = read('resources/js/components/pm/PublicPageBanner.tsx');
    assert.match(banner, /showBreadcrumb = true/);
    assert.match(banner, /\{aside \? <div className="pm-public-banner-split"/);
    assert.match(banner, /: heading\}/);
    assert.match(banner, /\{description && <p>\{description\}<\/p>\}/);
});
