# Membership lifecycle update

Base: Archive 3(5).zip. Apply as replacement files to project root.

- Member usage displays effective membership, activation, expiry, wallet and concurrency together. Grant/restriction forms are collapsed by default; existing audited actions retained.
- Verified active paid terms take precedence over complimentary terms. Paid complimentary grants require both start and end dates. Expiry is exclusive; future terms do not grant early access. Access resolution does not require a scheduled downgrade job.
- Signup validates a current active catalog price/duration and displays the resolved membership. Retrying completed signup cannot extend a grant. Complimentary paid signup is still subject to existing configuration; paid checkout is not newly introduced by this patch.
- Complimentary renewal extends the existing active end date or starts a new term after expiry. Stale renewal submissions are rejected. Paid renewals use the existing verified settlement path and append terms without overlap. Plan changes do not rewrite previously purchased terms.
- Refill settlement rechecks the central refill policy. Published module middleware defaults to denial for unknown features; member-facing routes also check admin accounts, with admin route exceptions.
- Legacy undated complimentary Plus/Pro grants no longer give paid access: review and assign a valid term before deployment. No data deletion or schema migration. Existing purchased and issued credit balances are retained. Previously granted credits remain governed by wallet grant expiry and feature permissions.

Validation in this environment: PHP syntax on all changed PHP files (20); TypeScript transpilation diagnostics on 2 changed TSX files. No Composer vendor or frontend dependencies in archive; Laravel integration tests and full build not executed. Added lifecycle regression tests and updated legacy fixtures. All independent feature endpoints have not been audited or verified in this patch. Test on staging before production.
