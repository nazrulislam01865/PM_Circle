# Using Plan & usage

## For members

1. Sign in and open **Account → Plan & usage**. The first card displays the assigned plan, paid or complimentary status, activation and expiry dates, days remaining and the next scheduled term, if any.
2. Select **Compare and upgrade plans** (Free), or **Upgrade, downgrade or renew** (a dated plan). The comparison uses administrator-published plan names, duration and price options. Newly published custom plans can appear without a new code release. A plan that is not open to new acquisition or has no purchasable term cannot begin paid checkout.
3. Select a duration and review an upgrade, different paid plan or renewal. Review the total term price, duration and start date. Confirm the selection before opening the merchant checkout. Current access never changes merely because the review page opens. There is no automatic renewal or charge.
4. Existing prepaid terms remain intact. A paid successor starts after those terms, or after the current complimentary term, following verified payment. A late renewal begins upon verified payment. When an effective term expires, access falls back to Free if there is no other eligible term.
5. For prepaid members, **Downgrade to Free at term end → Confirm return at term end** schedules the end of paid access without deleting purchase records, forfeiting prepaid time or creating a refund. An administrator-assigned complimentary term expires on its assigned date; a member cannot silently revoke or extend that administrator grant. Contact support for changes to an assigned term.
6. Paid activation is **unavailable** until the commercial release, payment flag, approved merchant adapter and redirect allowlist are configured. This package does not change those production settings or connect a merchant.
7. The service panel shows plan entitlements, not a promise of current global module/provider availability. **AI response & token limits** shows effective shared, module and individual feature rules, remaining response/output-token counts and reset periods. Dhaka calendar dates define daily, Monday-start weekly, and monthly periods. Pending work reserves capacity. A user-specific rule replaces its matching plan rule, not unrelated rules. Shared and individual limits both apply.
8. **Shared AI credits** are a separate wallet with available/reserved amounts. Completing an action may consume credits while token limits are a separate measure. The monthly activity section shows completed requests. Expand **Credit details, refills & account history** to see the allocation, grant balances, feature activity, and owner-scoped history. Refill eligibility remains controlled by policy.

## For administrators

- **Membership & billing → Plans & pricing**: create, configure duration prices, and explicitly publish a custom plan; use retirement for closing new acquisitions. This is separate from enabling merchant checkout.
- **Membership & billing → Module access**: configure and publish actual access for each plan. For a newly added plan, unconfigured capabilities are denied; no automatic inheritance from Plus or Pro. Review this before publishing to members.
- **Membership & billing → Member memberships**: search for a specific member, grant or renew/extend complimentary access, choose a future start where available, or revoke the grant with a reason. Do not use a grant to fabricate a paid receipt.
- **AI & editorial → AI Management → Request allowances**: set recurring response and output-token limits by plan and by individual member. Use the combined allowance and module-level limits (Daily Challenge Answer Review, Course, Exam Simulator, Resume Builder, Interview Preparation, Ask AI); advanced operation rules remain optional. Use the member directory's All members or New members tabs for personal overrides. Review credit grants and wallet policy separately, as increasing a quota cannot grant a disabled module or issue credits.
- Daily Challenge and Newsroom staff generation continue to use their editorial configurations. Member AI assessment requests use central member limits. Ordinary Newsroom comments are not AI requests.

## Focused QA

Synthetic Laravel database tests, not live production data:
- 23 existing regression tests passed (563 assertions) covering membership validity, public comparison visibility, member billing views, and existing member-period rules. Evidence: `member-experience-regression.json`.
- Three new integration tests passed (50 assertions) covering published and retired custom plan codes, positive immutable checkout prices, grant-only exclusion, Free-release previews without paid prices, exact expiry/free fallback, next prepaid term, and the owner-scoped usage meter matching the gateway admission counts. This includes reservations, failed output, historic lesson requests, diagnostic exclusions and another user's usage. Multiple limits with the same daily reset require only two grouped policy+ledger queries. Evidence: `member-experience-phpunit.json`.
- The TypeScript compiler exited 0 in the frozen member-source pass. The separate existing React SSR comparison/registration regression passed seven scenarios (Free, absent/partial catalog, published previews and disabled paid activation). Run the reproducible commands below from the project root after installing locked dependencies.

```bash
php vendor/bin/phpunit tests/Feature/Billing/MembershipValidityTest.php tests/Feature/Billing/MemberBillingViewsTest.php tests/Feature/Billing/PublicComparisonFeatureVisibilityTest.php tests/Feature/AI/MemberPeriodAllowanceTest.php tests/Feature/Billing/MemberPlanLifecycleExperienceTest.php
node --test tests/Regression/freeReleasePricing.test.cjs
npm run types:check
```

The integrated release QA covers the final responsive member checkout flow separately. No real payment or provider request was made by the above focused tests.

Additional rendering regressions passed: all six billing-review cases, including a configured positive-price review with a disabled checkout button until acknowledgement, guest and zero-price exclusions, and the real catalog display (evidence: `member-billing-render.log`); both dedicated usage-meter and comparison-dialog assertions (evidence: `member-usage-render.log`).

**Final button visual correction:** The shared outline styling now keeps **Downgrade to Free at term end** readable against the card in either theme. Independent Chromium QA recorded 24 passing observations on the final client assets at 390px and 1440px in light and dark modes. The minimum measured text contrast across the default, hover, keyboard-focus and confirmation states was **6.08:1**; controls were 44px high and keyboard focus used a visible two-pixel outline. No horizontal page overflow. The heading was hit-test-visible at the top of the viewport (scroll position 0), with screenshots captured without the misleading scrolled full-page sticky header. See `member-button-contrast.json` and the four `usage-*.png` screenshots. No changes to existing member chrome.
