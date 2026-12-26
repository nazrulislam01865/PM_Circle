# Member plan changes: verification

**Verified locally:** 21 Laravel HTTP/service tests, 188 assertions passed. The result from PHPUnit is next to this note. Fresh SQLite fixtures; frozen UTC dates; no production records, external HTTP, provider credentials or real charges. These tests verify the application and a simulated merchant callback, not a live gateway integration.

Run locally after installing the locked test dependencies:

```bash
php vendor/bin/phpunit tests/Feature/Billing/MemberPlanTransitionsTest.php tests/Feature/Billing/CentralPaymentTest.php
```

| Scenario | Verified outcome |
|---|---|
| Checkout unavailable | Free release, disabled/unbound merchant or missing redirect allowlist cannot initiate new orders. |
| Catalog eligibility | A published, active fourth plan is accepted; draft, retired, superseded, disabled and grant-only offers cannot start an order. A grant-only price does not grant access. |
| Upgrade, downgrade, renewal | The chosen immutable price is charged only by the operator-configured merchant. A request starts a **pending** order, not access. Only the independently confirmed receipt adds a term; early paid successors start after the purchased time, or at the end of the current complimentary term. A late renewal starts on confirmation, not in the expired gap. |
| Cross-month boundary | A 31 January one-month term ends on 28 February. A paid successor starts exactly then. With no other valid grant, access falls back to Free at the expiry instant without waiting for a scheduled job. |
| Member chooses Free | Explicitly confirmed, authenticated, member-scoped end-at-term changes only the last paid term; no earlier access is lost, no purchased time is erased, no new charge is created. Stale/foreign term references are rejected. Retrying the same change records one event. |
| Receipt and history | Replayed receipts do not double-grant. Verified purchases remain valid when an offer retires after checkout. Refunds of future terms revoke them without rewriting the original purchased dates. Older pending orders retain their original scheduling rules. |
| Billing separation | Membership checkout and AI credit purchases remain separate; verified refunds and chargebacks are handled independently of the new-checkout switch. |

Paid controls in a production environment must remain unavailable until a real, independently tested merchant adapter, commercial release, payment switch, and redirect allowlist are configured. No live adapter or automatic billing was enabled by this change.
