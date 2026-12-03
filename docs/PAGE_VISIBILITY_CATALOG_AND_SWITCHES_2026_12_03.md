# Page visibility catalog and switches

The admin catalog now groups actual public/member routes by feature, includes individual detail/workspace screen types and lists protected and currently unavailable pages for reference. Existing setting keys and their broad parent rules are preserved. Child switches are independent when their parent is visible; hiding a parent takes precedence over its descendants. A saved child setting remains intact when its parent is restored. Parameterized routes are controlled by page type, not by individual course, member or report record.

The shared button-based switch uses `role="switch"`, `aria-checked`, keyboard activation and existing admin tokens. Search covers every category. Protected rows cannot be submitted as visibility changes; the two unrouted Careers screens are explicitly marked unavailable. Existing feature flags (including Resume & imports) and membership entitlements are still authoritative. The shared catalog/PMP alias and the dashboard/community alias retain their previous behavior.

The existing middleware remains authoritative for matching detail routes. The same path templates are supported in the client, including numeric IDs and exclusions for static route segments. Contextual links keep their unavailable dialog; ordinary discovery links use the existing filter or a scoped observer for parameterized links. No new database table, migration, API, or per-link database query is required.

Verification: standalone PHP route checks and Node regression tests run without Laravel dependencies. Full integration, full production build and browser checks still need an installed application.
