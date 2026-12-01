# AI credit allocation admin simplification

## Scope
Admin > AI usage management now opens on the Plan credits & limits tab for
active, email-verified administrators. Plus and Pro are grouped independently:
monthly credits first, effective daily/cycle/concurrent reply limits next,
with the detailed reply and PMP token editor expandable. Free remains optional.
Existing refill packages, feature charges and budget pages are linked.

## Allocation and accounting
- Save immediately using server time or schedule a future activation.
- Versioned plan and credit publications retain existing audit history.
- Existing member wallets, paid refills, subscriptions, request settlement,
  credit expiration, and scheduled grant rules are unchanged.
- Paid monthly allowance changes apply to eligible subscription cycles starting
  on or after activation; complimentary grants follow existing eligibility and
  calendar-month rules. Manual grants can cover an individual current-cycle
  adjustment, limited to 500 credits per action.
- Zero daily/cycle/concurrent or token limits can block the corresponding AI use.
- Reports, quota and credit management access are inherited automatically from
  the existing active, email-verified administrator role. No separate permission
  provisioning, database writes or HTTP role assignment is required. Existing
  granular prompt and provider-model-price permissions are unchanged. Removing
  the administrator role, suspending the account or removing verification blocks
  inherited access even if historical permission rows remain.
- Deployment rollout flags and hard resource ceilings are shown but not
  changed from the admin screen.

## Member operations
- Search member by name or email, see wallet, effective quotas and concurrent
  usage, recent credit grants and request error codes.
- Credit grant references are generated automatically and retained on retries
  until a successful response. Audit reasons and optional expiry remain.
- A provider-status-unknown request can be reconciled using the existing
  settlement service only after administrator confirmation of upstream outcome.
  The request status and audit write are protected by one transaction.
- Reports include an opt-in read-only consistency check. No automatic financial
  repair, quota reset or pending-request cancellation has been added.

## Deployment
No migration or dependency changes. Build frontend assets and clear Laravel
optimization caches. Restart queue workers to load updated service code.
The application must have the existing AI tables. No AI credit permission
provisioning command is needed.
The existing server rollout configuration still controls automatic grants,
purchases and the hard ceilings.

## Validation
40 focused Node regression checks passed with --experimental-strip-types;
PHP lint and TSX transpilation passed. New Laravel feature tests were added
but were not executed because the supplied archive has no installed vendor
or node_modules dependencies. Full frontend build and browser integration
are unverified.
