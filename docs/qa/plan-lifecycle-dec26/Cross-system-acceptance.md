# Plan & Usage: cross-system acceptance

These checks run in isolated local environments, not on deployed customer data. The same two real Laravel HTTP journeys passed with 129 assertions on each of SQLite and PostgreSQL 17.12. They exercise the catalog, settings, entitlements, shared usage ledger, grants, payments and member read model together, not mocked versions of these modules. A final expanded native PostgreSQL group covering catalog, module access, limits, transitions and complimentary credit issuance passed **38/38 tests (661 assertions)**; those 38 include the two journeys, not two additional tests. The same 12 complimentary tests also passed on SQLite (63 assertions), including exactly two queries for a fully funded member sweep. The old complimentary test fixture now seeds legitimate catalog identities to respect the new PostgreSQL foreign key; all existing assertions are unchanged. Database fixtures and all payment notifications were synthetic. The payment gateway in the tests was simulated, and the harness rejects stray HTTP requests.

| Journey | Observed result |
|---|---|
| Add a fourth plan without code | Created **Studio** through the admin endpoint, set its term and price, reviewed and published it. Configured its Exam Simulator services in the existing module matrix and a one-response / 100-output-token daily exam-group cap in AI Management. No implicit access from the tier name. |
| Assign and enforce | An admin scheduled a one-month grant for a single member. Before its start, the simulator was unavailable. At its start the Plan & Usage screen and simulator route agreed. Another member stayed Free and could not change a grant or quota. |
| Meter the service that was granted | A synthetic completed explanation counted as one reply and 12 output tokens in the member’s usage screen. An additional follow-up operation was refused under the same exam-group cap. No external provider call was made. |
| Retire and expire | Retiring Studio prevented new assignments but kept its active holder’s access. At the precise end of the term, with no scheduled job run, the same member read Free and the simulator was no longer available. The historical grant row remained. |
| Change / renew / finish a paid term | Disabled checkout created no order. With a fake configured provider, the first settled order activated Studio. A separately verified change to Plus and an early renewal were appended without overlap; repeating the verified notification did not double-grant. Only the owner could end the last prepaid term. Access fell back to Free at the recorded end; all three orders and terms were retained. |

Run the two journeys in the ordinary test environment from the project root:

```sh
php vendor/bin/phpunit tests/Feature/Billing/CustomPlanJourneyTest.php
```

The normal PHPUnit configuration intentionally uses SQLite. PostgreSQL QA was run separately with PostgreSQL 17 explicitly selected, a temporary isolated database and the native PHP PostgreSQL driver. Never point test suites at a production database.

## Actual PostgreSQL upgrade, not SQL preview

The previous release was first migrated from empty (191 migrations), seeded with its standard catalog and a real fixture Plus grant. The candidate then ran its two new migrations against those existing tables. The original grant remained identical, and a fourth plan with a valid dated grant was accepted and resolved to its own code by Laravel. The database rejected a new unknown identity and an empty interval. Both membership constraints validated on the clean fixture. A second upgrade contained an unknown, undated legacy row: the migration preserved it verbatim, the resolver returned Free and no new invalid identity could be inserted. In this case the PostgreSQL foreign key is intentionally marked not validated for historical records. Do not delete or change an old record to manufacture a plan.

## Query cost

In an independently analyzed PostgreSQL fixture containing 6,000 additional members (3,000 paid terms and 3,000 complimentary), five consecutive effective-plan reads for one user generated one SQL query. PostgreSQL used the existing `subscriptions_user_id_status_ends_at_index` and `temporary_memberships_user_id_unique`, not whole-table scans. This is evidence about the query shape and request-scoped cache, not a production latency guarantee. Separate resolver tests cover exact start and end invalidation and the transaction bypass.

## Limits of the result

No real merchant charge, credential, provider call, subscription, production deployment or database change was involved. Manual renewal buys another prepaid term only after verified settlement; it does not charge a card automatically. Real merchant integration and operational confirmation remain separate before enabling paid sales.
