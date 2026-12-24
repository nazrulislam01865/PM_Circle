# Full tracker task catalogue (462 rows)

Source: `PMwaypoint_Module_Wise_Microtask_Tracker_V2.xlsx` → `Task Tracker` tab. The task names and acceptance checks below preserve workbook wording; the module plans add QA procedures. This catalogue does not change status or ownership.

## Cleanup and website

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| CLN-001 | Audit | List public website pages | Each public URL is recorded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-002 | Audit | List signed-in screens | Each member screen is recorded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-003 | Audit | List admin screens | Each admin route is recorded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-004 | Audit | List active APIs | Every exposed endpoint is classified | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-005 | Database | Take database backup | Backup file is stored securely | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-006 | Database | Back up uploaded files | Storage snapshot is available | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-007 | QA | Restore backup in staging | Restored records match the backup | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-008 | Audit | Identify dummy user IDs | Test accounts are separated from real users | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-009 | Audit | Identify dummy post IDs | Real posts are excluded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-010 | Audit | Identify dummy comment IDs | Real comments are excluded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-011 | Audit | Identify dummy reaction IDs | Real reactions are excluded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-012 | Audit | Identify dummy attachment IDs | Real attachments are excluded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-013 | Audit | Identify the three test course IDs | Exactly three target courses are documented | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-014 | Database | Export test course records | Lessons, questions and dependent records are included | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-015 | Database | Check existing course enrollments | Genuine learner progress is protected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-016 | Approval | Submit deletion list for approval | Aminul approves exact record IDs before cleanup | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-017 | Database | Remove approved dummy comments | Only approved comment IDs are affected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-018 | Database | Remove approved dummy reactions | Only approved reaction IDs are affected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-019 | Database | Remove approved dummy posts | Only approved post IDs are affected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-020 | Database | Remove approved dummy files | No genuine attachment is removed | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-021 | Database | Remove approved dummy accounts | No genuine account is removed | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-022 | Database | Archive or delete first test course | Approved first course is absent from catalog | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-023 | Database | Archive or delete second test course | Approved second course is absent from catalog | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-024 | Database | Archive or delete third test course | Approved third course is absent from catalog | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-025 | QA | Check orphaned course records | No orphan lesson, question or result remains | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-026 | QA | Reconcile post-cleanup record counts | Before and after counts match approvals | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-027 | QA | Verify genuine accounts remain | Sample genuine accounts still work | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-028 | QA | Verify genuine activity remains | Real content and learner progress persist | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-029 | Frontend | Remove dummy homepage banners | Only approved banners remain | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-030 | Frontend | Remove placeholder text | No lorem ipsum or test copy remains | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-031 | Frontend | Remove fake statistics | All displayed metrics are approved | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-032 | Frontend | Remove sample testimonials | No invented testimonials remain | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-033 | Frontend | Replace broken public images | Images render or show an intentional placeholder | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-034 | Frontend | Remove fake links | No dummy link remains | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-035 | Frontend | Hide unfinished navigation items | No unfinished public route is advertised | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-036 | Ops | Invalidate relevant caches | Old test content is no longer served | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-037 | Ops | Update sitemap | Removed or private URLs are excluded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-038 | QA | Verify cleaned public catalog | No test course is visible | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-039 | QA | Verify cleaned public feed | No approved-for-removal post remains | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CLN-040 | QA | Verify old dummy direct URLs | Removed resources no longer resolve publicly | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |

## Core platform

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| CORE-001 | QA | Verify homepage opens | Homepage loads without console or server error | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-002 | QA | Verify About page | Approved page opens | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-003 | QA | Verify contact links | Contact destinations work | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-004 | QA | Verify privacy notice | Current privacy notice is accessible | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-005 | QA | Verify terms page | Current terms are accessible | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-006 | QA | Verify social links | Links lead to approved accounts | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-007 | QA | Verify primary navigation | Every visible menu item opens its intended route | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-008 | QA | Verify footer links | Every visible footer link resolves | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-009 | QA | Verify logo and favicon | Approved branding appears | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-010 | QA | Verify 404 state | Unknown routes show a clean not-found page | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-011 | QA | Verify public link preview | Sharing metadata displays approved title and image | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-012 | QA | Verify mobile navigation | Menu opens and closes without clipping | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-013 | QA | Verify keyboard navigation | Primary controls are reachable with keyboard | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CORE-014 | Frontend | Refine responsive spacing | No layout overflow at narrow widths | Nazrul | P1 | 3. Staging / next | Open |  |
| CORE-015 | Frontend | Refine field labels | Input labels are readable and accessible | Nazrul | P1 | 3. Staging / next | Open |  |
| CORE-016 | Frontend | Refine focus indicators | Focused control is visible | Nazrul | P1 | 3. Staging / next | Open |  |
| CORE-017 | Frontend | Standardize loading state | Pending requests show feedback | Nazrul | P1 | 3. Staging / next | Open |  |
| CORE-018 | Frontend | Standardize error state | Failed requests show useful messages | Nazrul | P1 | 3. Staging / next | Open |  |
| CORE-019 | Frontend | Standardize empty state | Empty lists show approved copy | Nazrul | P1 | 3. Staging / next | Open |  |

## Sign in and sign up

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| AUTH-001 | QA | Test valid registration | New account is created | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-002 | QA | Test required registration fields | Empty mandatory field is rejected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-003 | QA | Test invalid email registration | Invalid email is rejected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-004 | QA | Test duplicate email registration | Existing email does not create another account | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-005 | QA | Test password validation | Invalid password is rejected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-006 | QA | Test email verification if enabled | Correct token verifies intended account | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-007 | QA | Test expired verification token if enabled | Expired token is rejected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-008 | QA | Test valid sign-in | Correct credentials open member area | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-009 | QA | Test invalid sign-in | Wrong password does not authenticate | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-010 | QA | Test sign-out | Member session is no longer authorized | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-011 | QA | Test password reset request | Reset request returns safe response | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-012 | QA | Test valid password reset | New password works | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-013 | QA | Test expired reset token | Expired token cannot change password | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-014 | QA | Test reused reset token | Used token cannot change password again | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-015 | QA | Test session expiry | Expired session returns to sign-in | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-016 | QA | Test registration on mobile | Form submits at phone width | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-017 | QA | Test sign-in on mobile | Form submits at phone width | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-018 | QA | Test guest access to member page | Guest is denied or redirected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| AUTH-019 | QA | Test new member role | New account has no admin privilege | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |

## Security and AI controls

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| SEC-001 | Security | Check HTTPS enforcement | HTTP redirects to HTTPS | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-002 | Security | Check production error responses | No stack trace or credentials are exposed | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-003 | Security | Check session cookie flags | Cookie flags match the authentication design | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-004 | Security | Check login throttling | Repeated failed sign-ins are rate limited | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-005 | Security | Check tokens in URLs | Sensitive tokens are not leaked in ordinary URLs | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-006 | Security | Check admin route authorization | Free account cannot open admin route | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-007 | Security | Check admin API authorization | Free account cannot invoke admin API | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-008 | Security | Check profile object ownership | A member cannot read private data of another member | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-009 | Security | Check community post ownership | A member cannot edit another member's post | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-010 | Security | Check community comment ownership | A member cannot edit another member's comment | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-011 | Security | Check private resume ownership | Unauthorized account cannot fetch CV draft | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-012 | Security | Check interview attempt ownership | Unauthorized account cannot fetch private attempt | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-013 | Security | Check course progress ownership | Another member cannot read private progress | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-014 | Security | Check server-side input validation | Malformed input is rejected by API | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-015 | Security | Check text output encoding | Harmless script test displays as text | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-016 | Security | Check database query handling | Review finds no unsafe query concatenation | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-017 | Security | Check CSRF protection where applicable | Untrusted cross-site state change fails | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-018 | Security | Check CORS allowlist | Unapproved origins cannot read protected API | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-019 | Security | Check allowed upload extensions | Disallowed type is rejected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-020 | Security | Check upload file signatures | Mismatched actual file type is rejected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-021 | Security | Check upload size limit | Oversized file is rejected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-022 | Security | Check upload filenames | Path traversal test is rejected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-023 | Security | Check executable upload handling | Executable file is rejected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-024 | Security | Check private file storage | Private file has no public URL | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-025 | Security | Check malware scan configuration | Supported scanner is enabled or risk recorded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-026 | Security | Inspect client bundles for secrets | No API key appears in frontend assets | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-027 | Security | Inspect repository for secrets | Secret scan has no unresolved exposure | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-028 | Security | Inspect logs for personal data | Sensitive values are redacted | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-029 | Security | Check AI provider key storage | Keys exist only in server secret storage | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-030 | Security | Test challenge prompt injection | Untrusted answer cannot override evaluation policy | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-031 | Security | Test news source prompt injection | Untrusted source text cannot override generation policy | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-032 | Security | Check AI output schema validation | Malformed model response is rejected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-033 | Security | Check AI output rendering | Untrusted output is safely displayed | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-034 | Security | Check AI token caps | Over-limit request is rejected or bounded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-035 | Security | Check AI per-user rate limit | Excess requests are rate limited | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-036 | Security | Check AI request timeout | Slow request terminates safely | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-037 | Security | Check AI retry cap | Failed calls stop at configured limit | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-038 | Security | Check AI budget alert | Synthetic threshold triggers alert | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-039 | Security | Check AI generation kill switch | Disabled generation makes no provider call | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-040 | Security | Run dependency vulnerability scan | Report records current vulnerabilities | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-041 | Security | Review high/critical scan findings | Exploitable findings fixed or affected feature disabled | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-042 | Security | Check database account privileges | Application account has required privileges only | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-043 | Security | Check backup access permissions | Unauthorized user cannot read backups | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-044 | Security | Check admin audit logging | Test admin action is recorded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-045 | Security | Check log access permissions | Non-admin cannot read internal logs | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| SEC-046 | Security | Document data retention policy | Retention and deletion rules are recorded | Nazrul | P1 | 3. Staging / next | Open |  |

## Plans and payment

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| PLAN-001 | Backend | Create or verify Free plan | Free plan has stable ID | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-002 | Backend | Assign new users Free plan | New account receives Free entitlement | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-003 | Backend | Migrate eligible existing users to Free | Admin roles and genuine records are preserved | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-004 | Backend | Define guest feature access | Guest access matches approved policy | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-005 | Backend | Define Free feature access | Approved non-AI modules are allowed | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-006 | Backend | Block Free resume generation | Public API denies before model call | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-007 | Backend | Block Free interview generation | Public API denies before model call | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-008 | Backend | Block Free PMP exam access | Public API denies protected exam route | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-009 | Backend | Block Free personalized course generation | Public API denies before model call | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-010 | Backend | Deny unknown feature IDs | Unrecognized feature is denied | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-011 | Backend | Disable live checkout endpoint | No public user can initiate payment | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-012 | Frontend | Hide checkout action | Public UI has no active checkout | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-013 | Frontend | Hide unapproved paid prices | No unapproved pricing is advertised | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-014 | QA | Test Free access to community | Free member can participate | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-015 | QA | Test Free access to news | Free member can read articles | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-016 | QA | Test Free access to daily challenge | Free member can submit an answer | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-017 | QA | Test direct disabled AI endpoint | Server denies request without provider cost | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PLAN-018 | Backend | Define future plan IDs | Plan IDs can be configured without code changes | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-019 | Backend | Define configurable feature limits | Quotas are stored per plan | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-020 | Backend | Create subscription state model | Active, expired and cancelled states are supported | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-021 | Backend | Create usage ledger | Feature calls have user and usage reference | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-022 | Backend | Define upgrade entitlement rule | Verified upgrade activates approved permissions | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-023 | Backend | Define downgrade entitlement rule | Permissions revert at approved effective date | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-024 | Backend | Define expiry entitlement rule | Expired paid permission is revoked | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-025 | Admin | Create plan configuration screen | Authorized admin can configure plan rules | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-026 | Backend | Define gateway adapter contract | Provider can be selected later | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-027 | Backend | Create payment order record | Order has internal ID and plan reference | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-028 | Backend | Store payment amount server-side | Client amount cannot override server amount | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-029 | Backend | Store gateway reference | Provider reference maps to order | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-030 | Backend | Store payment status | Pending, success, failure and cancellation are distinct | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-031 | Backend | Design webhook signature validation | Only verified events are accepted | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-032 | Backend | Design webhook deduplication | Same event cannot grant entitlement twice | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-033 | Backend | Design payment reconciliation | Order status can be verified with gateway | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-034 | Backend | Require verified settlement for entitlement | Browser redirect alone cannot grant paid access | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-035 | Frontend | Prepare billing history view | Transaction reference and status have a gated view | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-036 | Frontend | Prepare receipt view | Gated receipt shows transaction reference | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-037 | Admin | Prepare refund support workflow | Refund request can be recorded | Nazrul | P1 | 3. Staging / next | Open |  |
| PLAN-038 | Approval | Confirm provider selection | Aminul approves gateway before integration | Nazrul | P2 | 4. Paid release | Open |  |
| PLAN-039 | Approval | Confirm paid plan configuration | Aminul approves prices, currency, limits and rules | Nazrul | P2 | 4. Paid release | Open |  |
| PLAN-040 | QA | Test sandbox payment success | Verified success grants right entitlement | Nazrul | P2 | 4. Paid release | Open |  |
| PLAN-041 | QA | Test sandbox payment cancellation | Cancelled payment grants no entitlement | Nazrul | P2 | 4. Paid release | Open |  |
| PLAN-042 | QA | Test sandbox payment failure | Failed payment grants no entitlement | Nazrul | P2 | 4. Paid release | Open |  |
| PLAN-043 | QA | Test sandbox payment timeout | Pending status reconciles correctly | Nazrul | P2 | 4. Paid release | Open |  |
| PLAN-044 | QA | Test invalid webhook signature | Unverified event is rejected | Nazrul | P2 | 4. Paid release | Open |  |
| PLAN-045 | QA | Test duplicate webhook | Duplicate event has no second effect | Nazrul | P2 | 4. Paid release | Open |  |
| PLAN-046 | QA | Test mismatched webhook amount | Mismatched amount does not grant entitlement | Nazrul | P2 | 4. Paid release | Open |  |
| PLAN-047 | QA | Test subscription expiry | Paid entitlement expires correctly | Nazrul | P2 | 4. Paid release | Open |  |
| PLAN-048 | QA | Test subscription restoration | Verified renewal restores permission | Nazrul | P2 | 4. Paid release | Open |  |

## Community

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| COM-001 | Frontend | Check feed list layout | Posts render in chronological order | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-002 | Frontend | Check post detail layout | Selected post opens correctly | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-003 | QA | Test feed pagination | Next page adds posts without duplicates | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-004 | QA | Test feed empty state | No dummy content is shown | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-005 | QA | Test post image display | Uploaded image renders | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-006 | QA | Test broken media state | Missing media does not break feed | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-007 | Frontend | Check mobile feed layout | Cards fit phone width | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-008 | QA | Test create text post | New post appears after refresh | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-009 | QA | Test create image post if enabled | Valid image is attached | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-010 | QA | Test edit own post | Edited text persists | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-011 | QA | Test delete own post | Deleted post disappears | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-012 | QA | Test add comment | Comment appears on correct post | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-013 | QA | Test edit own comment | Edited comment persists | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-014 | QA | Test delete own comment | Deleted comment disappears | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-015 | QA | Test reaction if enabled | Reaction count updates | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-016 | QA | Test remove reaction if enabled | Reaction count decreases | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-017 | QA | Test duplicate submission | Repeated click creates one post | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-018 | QA | Test post validation | Invalid or empty post is rejected | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-019 | QA | Test comment validation | Invalid or empty comment is rejected | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-020 | QA | Test guest feed visibility | Public visibility matches approved policy | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-021 | QA | Test Free member permissions | Free member can post and comment | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-022 | QA | Test cross-user post edit denial | Unauthorized edit fails | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-023 | QA | Test cross-user comment delete denial | Unauthorized delete fails | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-024 | QA | Test report post if enabled | Report reaches moderation process | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-025 | Admin | Verify moderation queue or manual process | Admin can review reported item | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-026 | Admin | Verify hide inappropriate post | Hidden post disappears from public feed | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-027 | Admin | Verify restrict abusive account | Restricted account cannot abuse feed | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-028 | QA | Verify moderation audit trail | Action and actor are recorded | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-029 | Backend | Check post submission rate limit | Excess posts are rejected | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-030 | Backend | Check comment submission rate limit | Excess comments are rejected | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| COM-031 | QA | Test comment notification if enabled | Correct recipient receives notification | Pritha | P1 | 3. Staging / next | Open |  |
| COM-032 | QA | Test notification link if enabled | Link opens relevant post | Pritha | P1 | 3. Staging / next | Open |  |
| COM-033 | QA | Test notification read state if enabled | Read state persists after refresh | Pritha | P1 | 3. Staging / next | Open |  |

## Profile and Resume Builder

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| PRO-001 | QA | Test member profile view | Own profile loads | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-002 | QA | Test profile name update | Updated name persists on refresh | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-003 | QA | Test profile contact update | Allowed editable contact fields persist | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-004 | QA | Test profile career details update | Career fields persist | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-005 | QA | Test profile field validation | Invalid field is rejected | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-006 | QA | Test avatar upload | Valid avatar displays | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-007 | QA | Test avatar removal | Profile returns to default avatar | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-008 | QA | Test profile privacy settings if enabled | Visibility follows selected setting | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-009 | QA | Test account deletion or support request flow | Existing approved request flow works | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-010 | QA | Test profile on mobile | Profile fits phone width | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-011 | Frontend | Display Free membership status | Member sees current Free plan | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-012 | Frontend | Show Resume Builder as unavailable | Public member cannot begin AI workflow | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-013 | QA | Test direct Resume Builder URL | Public member cannot enter protected module | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-014 | QA | Test direct resume generation API | Public call returns denial | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| PRO-015 | Refinement | Review Resume Builder prototype | Screen gaps are recorded | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-016 | Frontend | Connect profile details to resume draft | Existing profile fields prefill correctly | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-017 | Frontend | Build CV upload control if supported | Accepted file can be selected | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-018 | Backend | Validate CV file before parsing | Invalid document is rejected | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-019 | Backend | Extract supported CV content | Synthetic CV produces expected fields | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-020 | Backend | Create resume draft endpoint | Draft is linked to current member | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-021 | Frontend | Implement editable personal details | Edited details are shown | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-022 | Frontend | Implement editable experience section | Experience entries can be edited | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-023 | Frontend | Implement editable education section | Education entries can be edited | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-024 | Frontend | Implement editable skills section | Skills can be edited | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-025 | Backend | Save resume draft | Saved draft persists after refresh | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-026 | Backend | Save resume versions | Previous version remains recoverable | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-027 | Backend | Generate AI suggestions | Structured suggestions reference provided facts | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-028 | Backend | Reject fabricated credentials | Suggestions do not invent qualifications | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-029 | Frontend | Display AI suggestion | Suggestion is clearly distinguished from draft | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-030 | Frontend | Implement accept suggestion | Accepted change updates draft | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-031 | Frontend | Implement reject suggestion | Rejected change leaves draft unchanged | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-032 | Frontend | Implement resume preview | Preview reflects current draft | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-033 | Backend | Generate resume export | Export contains current approved draft | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-034 | Frontend | Implement download action | Member can download generated file | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-035 | Backend | Implement resume deletion | Own draft is removable | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-036 | QA | Test empty profile resume input | Clear missing-field guidance appears | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-037 | QA | Test long CV import | Supported long CV is parsed within limits | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-038 | QA | Test invalid resume file | Invalid file returns useful error | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-039 | QA | Test AI resume timeout | UI shows recoverable failure | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-040 | QA | Test resume export accuracy | Downloaded content matches approved preview | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-041 | QA | Test cross-user resume draft request | Private draft cannot be accessed | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-042 | QA | Test resume prompt injection | CV text cannot override generation rules | Pritha | P1 | 3. Staging / next | Open |  |
| PRO-043 | Security | Minimize personal data sent to AI | Only necessary CV fields are transmitted | Pritha | P1 | 3. Staging / next | Open |  |

## News and Insights

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| NEWS-001 | Admin | Review configured news topics | Topics match approved editorial scope | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-002 | Admin | Review tone configuration | Tone matches approved setting | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-003 | Admin | Review source configuration | Credible approved sources are configured | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-004 | Admin | Review excluded topics | Excluded categories are blocked | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-005 | Admin | Review publication schedule | Schedule uses Asia/Dhaka timezone | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-006 | QA | Test article generation preview | Generated draft is visible to admin | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-007 | QA | Test article editing | Edited article saves as draft | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-008 | QA | Test article publication | Approved article appears publicly | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-009 | QA | Test article unpublication | Unpublished article stops appearing | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-010 | QA | Test failed generation retry | Retry creates a valid draft or safe error | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-011 | Backend | Validate required article output fields | Malformed article cannot publish | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-012 | Backend | Validate source URL | Invalid source reference is rejected | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-013 | Backend | Validate publication date | Article date is stored correctly | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-014 | Backend | Check article deduplication | Repeated article is not duplicated | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-015 | Backend | Check publication state filtering | Draft articles cannot be fetched publicly | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-016 | Backend | Check generation job logging | Job outcome and usage are recorded | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-017 | QA | Test generated article source link | Link opens its referenced source | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-018 | QA | Test news list | Published article appears in list | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-019 | QA | Test article detail | Correct content opens | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-020 | QA | Test category filter if available | Results match selected category | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-021 | QA | Test search if available | Results match query | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-022 | QA | Test article share link | Share URL opens correct article | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-023 | QA | Test article mobile layout | Article is readable on phone | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-024 | QA | Test news empty state | Empty list has clear copy | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-025 | QA | Test news API error state | Failure shows useful message | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-026 | QA | Test provider outage with existing article | Published articles remain readable | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| NEWS-027 | QA | Test direct public article generation | Public user cannot invoke generation | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |

## Daily Challenge

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| DC-001 | Admin | Review challenge topic settings | Configured topics match approved scope | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-002 | Admin | Review difficulty settings | Difficulty values are valid | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-003 | Admin | Review scenario configuration | Generated scenario follows approved format | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-004 | QA | Test challenge generation preview | Admin sees generated draft | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-005 | QA | Test challenge editing | Modified draft saves | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-006 | QA | Test challenge publication | Published challenge appears on selected date | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-007 | QA | Test challenge archive | Archived item is available as approved | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-008 | QA | Test failed challenge generation retry | Retry creates at most one valid draft | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-009 | QA | Test today's challenge view | Correct Dhaka-date challenge appears | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-010 | QA | Test challenge archive view | Past approved challenges are displayed | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-011 | QA | Test challenge answer submission | Answer is saved to correct challenge | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-012 | QA | Test empty answer validation | Empty answer is rejected | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-013 | QA | Test answer submission loading state | Submit action shows pending state | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-014 | QA | Test mobile challenge layout | Question and answer field fit phone | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-015 | Backend | Create daily evaluation usage record | User and Dhaka date are recorded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-016 | Backend | Enforce one successful evaluation per day | Second evaluation cannot start | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-017 | Backend | Reserve daily quota atomically | Concurrent requests cannot exceed quota | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-018 | Backend | Release reservation on provider failure | Failed evaluation does not consume quota | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-019 | Backend | Return stored result for duplicate retry | Retry makes no duplicate model call | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-020 | Backend | Reset eligibility at Dhaka midnight | Next calendar day permits evaluation | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-021 | Frontend | Show available evaluation count | Eligible member sees one evaluation available | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-022 | Frontend | Show evaluation limit reached message | Used member sees clear daily limit text | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-023 | Frontend | Display evaluation score | Score is visible on correct answer | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-024 | Frontend | Display evaluation feedback | Feedback is readable | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-025 | QA | Test first evaluation request | One valid answer receives evaluation | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-026 | QA | Test second evaluation request | Second successful evaluation is denied | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-027 | QA | Test concurrent evaluation requests | At most one successful call occurs | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-028 | QA | Test duplicate request retry | Stored result is returned | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-029 | QA | Test failed evaluation retry | Failure does not consume valid quota | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-030 | QA | Test two separate user accounts | Each user receives independent quota | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-031 | QA | Test next-day evaluation | New Dhaka calendar day resets eligibility | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-032 | QA | Test direct API quota bypass | Server denies extra call | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-033 | QA | Test participation after quota used | Answers remain possible under suggested policy | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-034 | QA | Test evaluation rubric | Sample answer follows approved criteria | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-035 | QA | Test evaluation score bounds | Score stays within 0–10 | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-036 | QA | Test invalid evaluation response | Malformed output is not displayed | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-037 | QA | Test evaluation timeout | Failure is recoverable | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-038 | QA | Test provider outage | Published challenge remains readable | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| DC-039 | Approval | Confirm archive evaluation eligibility | Aminul confirms whether past challenges qualify | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |

## AI Interview Preparation

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| INT-001 | Frontend | Hide public interview entry | Free member sees no active generation action | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| INT-002 | QA | Test direct interview URL | Free member cannot open protected session | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| INT-003 | QA | Test direct interview generation API | Public request is denied | Pritha | P0 | 1. Pre-release | Open | 2026-12-25 |
| INT-004 | Refinement | Review interview prototype | Screen-level gaps are documented | Pritha | P1 | 3. Staging / next | Open |  |
| INT-005 | Frontend | Implement job role selection | Selected role is captured | Pritha | P1 | 3. Staging / next | Open |  |
| INT-006 | Frontend | Implement experience level selection | Selected level is captured | Pritha | P1 | 3. Staging / next | Open |  |
| INT-007 | Frontend | Implement skill selection | Selected skills are captured | Pritha | P1 | 3. Staging / next | Open |  |
| INT-008 | Backend | Create interview attempt | Attempt belongs to signed-in member | Pritha | P1 | 3. Staging / next | Open |  |
| INT-009 | Backend | Generate interview question set | Questions match role and configured count | Pritha | P1 | 3. Staging / next | Open |  |
| INT-010 | Backend | Validate generated questions | Invalid output is rejected | Pritha | P1 | 3. Staging / next | Open |  |
| INT-011 | Frontend | Display interview question | Correct current question is shown | Pritha | P1 | 3. Staging / next | Open |  |
| INT-012 | Frontend | Implement text answer field | Member can submit text | Pritha | P1 | 3. Staging / next | Open |  |
| INT-013 | Frontend | Implement voice answer if supported | Microphone recording requires permission | Pritha | P1 | 3. Staging / next | Open |  |
| INT-014 | Backend | Save interview answer | Answer is linked to correct attempt | Pritha | P1 | 3. Staging / next | Open |  |
| INT-015 | Frontend | Show session progress | Current question and total are accurate | Pritha | P1 | 3. Staging / next | Open |  |
| INT-016 | Backend | Score answer using rubric | Score follows configured criteria | Pritha | P1 | 3. Staging / next | Open |  |
| INT-017 | Backend | Validate evaluation output | Invalid score/feedback schema is rejected | Pritha | P1 | 3. Staging / next | Open |  |
| INT-018 | Frontend | Display question feedback | Feedback is shown for correct answer | Pritha | P1 | 3. Staging / next | Open |  |
| INT-019 | Frontend | Display final interview score | Score summary matches saved attempt | Pritha | P1 | 3. Staging / next | Open |  |
| INT-020 | Frontend | Display interview history | Own attempts are listed | Pritha | P1 | 3. Staging / next | Open |  |
| INT-021 | Backend | Persist unfinished attempt | Attempt can resume from saved state | Pritha | P1 | 3. Staging / next | Open |  |
| INT-022 | QA | Test interview early exit | Incomplete attempt is handled | Pritha | P1 | 3. Staging / next | Open |  |
| INT-023 | QA | Test resume interview | Session resumes at correct question | Pritha | P1 | 3. Staging / next | Open |  |
| INT-024 | QA | Test role-specific question generation | Question set matches selected role | Pritha | P1 | 3. Staging / next | Open |  |
| INT-025 | QA | Test configured question count | Generated count matches configuration | Pritha | P1 | 3. Staging / next | Open |  |
| INT-026 | QA | Test empty answer | Empty answer receives clear handling | Pritha | P1 | 3. Staging / next | Open |  |
| INT-027 | QA | Test long answer | Long answer is safely bounded | Pritha | P1 | 3. Staging / next | Open |  |
| INT-028 | QA | Test microphone denial if supported | Text fallback or clear guidance appears | Pritha | P1 | 3. Staging / next | Open |  |
| INT-029 | QA | Test interview provider timeout | Attempt remains recoverable | Pritha | P1 | 3. Staging / next | Open |  |
| INT-030 | QA | Test scoring consistency | Comparable samples follow rubric | Pritha | P1 | 3. Staging / next | Open |  |
| INT-031 | QA | Test cross-user attempt access | Unauthorized account is denied | Pritha | P1 | 3. Staging / next | Open |  |
| INT-032 | QA | Test interview prompt injection | Answer cannot override scoring rules | Pritha | P1 | 3. Staging / next | Open |  |
| INT-033 | Security | Minimize interview personal data | Only needed input goes to AI provider | Pritha | P1 | 3. Staging / next | Open |  |

## Courses

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| CRS-001 | Frontend | Show clean course catalog empty state | No test data is displayed | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CRS-002 | Frontend | Hide personalized course generation | Free member cannot start AI course generation | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CRS-003 | QA | Test direct personalized course API | Public generation request is denied | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CRS-004 | QA | Check old course links | Removed course pages are not public | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| CRS-005 | Refinement | Review course listing prototype | Catalog requirements are recorded | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-006 | Refinement | Review course detail prototype | Course detail requirements are recorded | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-007 | Refinement | Review lesson reading prototype | Reading requirements are recorded | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-008 | Refinement | Review assessment prototype | Quiz and result requirements are recorded | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-009 | Backend | Define course draft state | Unpublished course is not public | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-010 | Backend | Define lesson order | Lesson order is persisted | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-011 | Backend | Create enrollment endpoint | Eligible Free member can enroll | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-012 | Backend | Create lesson progress update | Reading progress is saved | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-013 | Backend | Create assessment attempt | Attempt links to learner and quiz | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-014 | Backend | Calculate quiz score | Score matches expected answers | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-015 | Backend | Save quiz result | Result persists after refresh | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-016 | Backend | Define course completion rule | Completion follows configured lesson/quiz rules | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-017 | Admin | Create course editor | Admin can save course draft | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-018 | Admin | Create lesson editor | Admin can save lesson content | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-019 | Admin | Implement lesson reorder | Saved lesson order is reflected | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-020 | Admin | Create practice scenario editor | Scenario is separate from reading text | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-021 | Admin | Create assessment question editor | Question saves with answer key | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-022 | Admin | Implement course preview | Admin can preview draft | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-023 | Admin | Implement publish course | Approved draft becomes public | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-024 | Admin | Implement unpublish course | Course no longer appears publicly | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-025 | Admin | Validate bulk import field mapping | Supported columns map to course fields | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-026 | Admin | Reject invalid bulk import row | Error identifies row and reason | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-027 | Frontend | Implement course catalog screen | Approved courses are listed | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-028 | Frontend | Implement course detail screen | Selected course details display | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-029 | Frontend | Implement enrollment action | Eligible user can enroll | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-030 | Frontend | Implement lesson reading screen | Reading content displays correctly | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-031 | Frontend | Implement lesson navigation | Next and previous lesson work | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-032 | Frontend | Implement practice scenario screen | Scenario is distinct from reading material | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-033 | Frontend | Implement sample answer view | Sample answer is accessible as approved | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-034 | Frontend | Implement quiz screen | Learner can select and submit answers | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-035 | Frontend | Implement quiz results screen | Saved score is displayed | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-036 | Frontend | Implement course progress indicator | Progress matches saved lesson completion | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-037 | Frontend | Implement course completion state | Completed course is identified | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-038 | QA | Test approved course enrollment | Free member enrolls successfully | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-039 | QA | Test resume lesson progress | Saved position is restored | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-040 | QA | Test correct quiz answer | Expected points are awarded | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-041 | QA | Test incorrect quiz answer | Expected points are withheld | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-042 | QA | Test quiz reattempt rule | Reattempt follows configuration | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-043 | QA | Test course completion | Completion rule updates status | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-044 | QA | Test long reading content | Text, lists and tables remain readable | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-045 | QA | Test lesson media | Images or other approved media render | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-046 | QA | Test lesson mobile layout | Long reading fits phone width | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-047 | QA | Test course accessibility | Reading and controls are keyboard-accessible | Nazrul | P1 | 3. Staging / next | Open |  |
| CRS-048 | QA | Test unauthorized course progress request | Private learner progress is denied | Nazrul | P1 | 3. Staging / next | Open |  |

## Release and deployment

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| REL-001 | Ops | Check production configuration | Correct environment settings are recorded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-002 | Ops | Dry-run schema migrations in staging | Migration completes without data loss | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-003 | Ops | Check scheduler health | Configured jobs run at intended times | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-004 | Ops | Check email service | Authorized test email is delivered | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-005 | Ops | Check storage connectivity | Authorized file read/write succeeds | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-006 | Ops | Check error monitoring | Test error appears in monitoring | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-007 | Ops | Check alert routing | Test alert reaches intended recipient | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-008 | Ops | Check production timezone | Application and scheduled jobs use approved timezone | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-009 | QA | Check public page response time | Slow page is identified and retested | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-010 | QA | Check feed API response time | No obvious unacceptable delay remains | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-011 | QA | Check image optimization | Large images load acceptably | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-012 | QA | Check repeated API calls | No unnecessary duplicate calls on page load | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-013 | QA | Check controlled concurrent requests in staging | Critical flows remain stable within test load | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-014 | QA | Check Chrome desktop smoke | Main free flow works in Chrome | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-015 | QA | Check Edge desktop smoke | Main free flow works in Edge | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-016 | QA | Check Android mobile smoke | Main free flow works on supported Android | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-017 | QA | Check iOS mobile smoke if available | Main free flow works on supported iOS | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-018 | Release | Review open P0 tasks | Every unresolved blocker has owner and action | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-019 | Release | Verify code review completion | Approved release changes are reviewed | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-020 | Release | Verify final database backup | Backup and restore evidence exists | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-021 | Release | Document rollback steps | Rollback procedure is available | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-022 | Release | Document feature flag rollback | Affected modules can be disabled | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-023 | Release | Document known limitations | Release scope and limitations are recorded | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-024 | Approval | Request release approval | Aminul records go/no-go decision | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| REL-025 | Release | Deploy approved release | Deployment finishes without error | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-026 | QA | Smoke test production sign-up | Authorized test user can register | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-027 | QA | Smoke test production sign-in | Authorized test user can authenticate | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-028 | QA | Smoke test production profile | Authorized profile change persists | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-029 | QA | Smoke test production community | Authorized test post works | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-030 | QA | Smoke test production news | Approved article opens | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-031 | QA | Smoke test production challenge | Authorized answer saves | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-032 | QA | Smoke test production evaluation | Authorized first evaluation works | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-033 | QA | Verify production disabled AI gates | Gated AI routes remain blocked | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-034 | QA | Verify production checkout is off | No live payment starts | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-035 | QA | Verify no dummy data reappeared | Public feed and catalog are clean | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-036 | Cleanup | Remove production smoke test records | Authorized test artifacts are removed | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-037 | Ops | Monitor production error log | New critical errors are addressed or rolled back | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-038 | Ops | Monitor generation jobs | Failed job is investigated | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-039 | Ops | Monitor evaluation usage | Unexpected quota or cost anomaly is investigated | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |
| REL-040 | Ops | Monitor member feedback | Reported launch blocker is recorded | Nazrul | P0 | 2. Deploy / monitor | Open | 2026-12-25 |

## PMP Exam Simulator

| Task ID | Work type | Microtask | Acceptance check | Owner | Priority | Phase | Status | Target date |
|---|---|---|---|---|---|---|---|---|---|
| PMP-001 | Frontend | Hide PMP Exam Simulator from public navigation | Free users cannot start exam | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PMP-002 | QA | Test direct PMP exam route | Free member is denied protected access | Nazrul | P0 | 1. Pre-release | Open | 2026-12-25 |
| PMP-003 | Refinement | Confirm exam format | Approved simulation format is documented | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-004 | Refinement | Confirm question count | Approved count is configured | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-005 | Refinement | Confirm timer duration | Approved duration is configured | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-006 | Admin | Create question bank import | Validated question rows import correctly | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-007 | Admin | Validate question answer keys | Missing or invalid answer key is rejected | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-008 | Admin | Create explanation field | Question explanation saves correctly | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-009 | Backend | Create exam attempt | Attempt belongs to signed-in learner | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-010 | Backend | Persist exam question order | Attempt retains its question sequence | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-011 | Backend | Save selected answers | Answers persist in correct attempt | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-012 | Backend | Persist remaining exam time | Timer state survives refresh | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-013 | Backend | Calculate final exam score | Score matches stored answer key | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-014 | Backend | Store completed attempt | Result persists after submission | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-015 | Frontend | Implement exam start screen | Authorized learner can begin exam | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-016 | Frontend | Implement question navigation | Learner moves between exam questions | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-017 | Frontend | Implement mark-for-review action | Marked questions are retained | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-018 | Frontend | Display remaining timer | Timer is displayed accurately | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-019 | Frontend | Implement exam submission action | Final submission is acknowledged | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-020 | Frontend | Display exam result | Score is shown from saved attempt | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-021 | Frontend | Display answer explanation | Approved explanation is shown after exam | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-022 | QA | Test exam timer expiry | Attempt submits or ends under approved rule | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-023 | QA | Test exam answer persistence | Answers survive refresh | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-024 | QA | Test correct answer scoring | Correct answer score is accurate | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-025 | QA | Test incomplete exam submission | Unanswered question follows approved rule | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-026 | QA | Test cross-user exam attempt access | Unauthorized account is denied | Nazrul | P2 | 5. PMP last | Open |  |
| PMP-027 | QA | Test paid plan exam entitlement | Only approved authorized plan can access | Nazrul | P2 | 5. PMP last | Open |  |
